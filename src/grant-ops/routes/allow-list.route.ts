import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import {
  isCaseworkingRolesUnavailable,
  toGasRefusal
} from '../use-cases/gas-refusal.ts'
import { toSaveFailure } from '../use-cases/save-failure.ts'
import { getGrantSettingsUseCase } from '../use-cases/grant-settings.use-case.ts'
import { getAllowListUseCase } from '../use-cases/get-allow-list.use-case.ts'
import type {
  AllowListFormSubmission,
  ReplaceAllowListOutcome
} from '../use-cases/replace-allow-list.use-case.ts'
import { replaceAllowListUseCase } from '../use-cases/replace-allow-list.use-case.ts'
import {
  allowListActiveTabKey,
  allowListSavedKey,
  saveProblemMessage,
  settingsChangedKey,
  toAdminHref,
  toAllowListInvalidPage,
  toAllowListPage,
  toAllowListRefusalPage
} from '../view-models/allow-list-page.view-model.ts'
import { toGasRevision } from '../view-models/settings-revision.view-model.ts'
import {
  refuseAdministration,
  respondToSaveError,
  respondToServiceProblem,
  respondToSaveRefusal
} from '../view-models/save-responses.view-model.ts'
import {
  rolesUnavailablePage,
  rolesUnavailableStatusCode
} from '../view-models/roles-unavailable-page.view-model.ts'

interface AllowListParams {
  code: string
}

const params = Joi.object({ code: Joi.string().required() })

const payload = Joi.object({
  sbi: Joi.string().allow('').required(),
  crn: Joi.string().allow('').required(),
  revision: Joi.any()
}).unknown(false)

const forbidden = 403

const viewRolesUnavailable = (h: ResponseToolkit) =>
  h
    .view('roles-unavailable', rolesUnavailablePage)
    .code(rolesUnavailableStatusCode)

/** GAS refuses administration with a 403, and answers a 503 naming the roles lookup when it cannot tell. */
const respondToAdministrationFailure = (h: ResponseToolkit, error: unknown) => {
  if (isCaseworkingRolesUnavailable(error)) {
    return viewRolesUnavailable(h)
  }

  if (toGasRefusal(error)?.statusCode === forbidden) {
    throw refuseAdministration()
  }

  throw error
}

const renderAllowListPage = async (
  h: ResponseToolkit,
  code: string,
  page: ReturnType<typeof toAllowListPage>,
  statusCode = 200
) =>
  h
    .view('allow-list', {
      ...page,
      settings: await getGrantSettingsUseCase(code),
      settingsFormAction: `${toAdminHref(code)}/settings`
    })
    .code(statusCode)

export const viewAllowListRoute: ServerRoute = {
  method: 'GET',
  path: '/grant-ops/grants/{code}/admin',
  options: { validate: { params } },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as unknown as AllowListParams
    try {
      const view = await getAllowListUseCase(code)
      const [saved] = request.yar.flash(allowListSavedKey)
      const [notice] = request.yar.flash(settingsChangedKey)
      const [activeTab] = request.yar.flash(allowListActiveTabKey)

      return await renderAllowListPage(
        h,
        code,
        toAllowListPage(code, view, { saved, activeTab, notice })
      )
    } catch (error) {
      return respondToAdministrationFailure(h, error)
    }
  }
}

export const resetAllowListRoute: ServerRoute = {
  method: 'GET',
  path: '/grant-ops/grants/{code}/admin/reset',
  options: { validate: { params } },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as unknown as AllowListParams

    // Permission is enforced by the view this redirects to, which makes its
    // own real GAS call. Checking here too would be a second audited read of
    // the whole list for a request that never shows or uses that data.
    request.yar.flash(allowListActiveTabKey, 'who-can-apply')
    return h.redirect(toAdminHref(code)).code(303)
  }
}

/**
 * GAS shapes the field values and GPA does not rebuild them from what the
 * user typed, so this doesn't try: it re-fetches the current saved state and
 * shows a generic banner. GAS's only documented allow-list refusal mode is
 * the shaped 'invalid' outcome, handled separately below - this is a
 * defensive fallback for anything else (an unshaped 400, or an unexpected
 * refusal shape).
 */
const renderGenericRefusal = async (
  h: ResponseToolkit,
  code: string,
  message: string
) => {
  const view = await getAllowListUseCase(code)

  return renderAllowListPage(
    h,
    code,
    toAllowListRefusalPage(code, view, message),
    400
  )
}

const respondToOutcome = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  outcome: Exclude<ReplaceAllowListOutcome, { outcome: 'saved' }>
) => {
  if (outcome.outcome === 'invalid') {
    return renderAllowListPage(
      h,
      code,
      toAllowListInvalidPage(code, outcome.view),
      400
    )
  }

  const { refusal } = outcome

  const handled = respondToSaveRefusal(request, h, code, refusal)

  if (handled) {
    return handled
  }

  return toSaveFailure(refusal) === 'invalid-request'
    ? renderGenericRefusal(h, code, saveProblemMessage)
    : respondToServiceProblem(request, h, code, new Error(refusal.message))
}

export const replaceAllowListRoute: ServerRoute = {
  method: 'POST',
  path: '/grant-ops/grants/{code}/admin',
  options: { validate: { params, payload } },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as unknown as AllowListParams
    // Permission is enforced by the real write below, not by a discarded
    // read here: GAS enforces access on every call, so a local pre-check
    // would only duplicate a decision GAS already makes for real.
    const { revision: field, ...entries } = request.payload as {
      sbi: string
      crn: string
      revision?: string
    }
    const form: AllowListFormSubmission = {
      ...entries,
      revision: toGasRevision(field)
    }

    try {
      const outcome = await replaceAllowListUseCase(code, form)

      if (outcome.outcome === 'saved') {
        request.yar.flash(allowListSavedKey, 'Allow list saved')
        request.yar.flash(allowListActiveTabKey, 'grant-setup')
        return h.redirect(toAdminHref(code)).code(303)
      }

      return await respondToOutcome(request, h, code, outcome)
    } catch (error) {
      return respondToSaveError(request, h, code, error)
    }
  }
}
