import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import { toGasRefusal } from '../use-cases/gas-refusal.ts'
import { toSaveFailure } from '../use-cases/save-failure.ts'
import { getAllowListUseCase } from '../use-cases/get-allow-list.use-case.ts'
import {
  getGrantSettingsUseCase,
  saveGrantSettingsUseCase
} from '../use-cases/grant-settings.use-case.ts'
import {
  allowListActiveTabKey,
  allowListSavedKey,
  grantSetupNotSavedMessage,
  saveProblemMessage,
  toAdminHref,
  toAllowListPage
} from '../view-models/allow-list-page.view-model.ts'
import { toGasRevision } from '../view-models/settings-revision.view-model.ts'
import { toWindowsSection } from '../view-models/window-table.view-model.ts'
import { respondToSaveError } from '../view-models/save-responses.view-model.ts'

const renderSetupError = async (
  h: ResponseToolkit,
  code: string,
  status: unknown,
  revision: unknown,
  message: string
) => {
  const view = await getAllowListUseCase(code)
  const { windows } = await getGrantSettingsUseCase(code)
  return h
    .view('allow-list', {
      ...toAllowListPage(code, view, {
        saved: undefined,
        activeTab: 'grant-setup'
      }),
      pageTitle: 'Error: Grant setup',
      settings: {
        open:
          status === 'open' ? true : status === 'closed' ? false : undefined,
        revision
      },
      windowsSection: toWindowsSection(code, windows),
      settingsFormAction: `${toAdminHref(code)}/settings`,
      settingsError: message,
      errorSummary: [{ text: message, href: '#grant-status' }]
    })
    .code(400)
}

const respondToSaveFailure = async (
  request: Request,
  h: ResponseToolkit,
  code: string,
  status: unknown,
  revision: unknown,
  error: unknown
) => {
  const refusal = toGasRefusal(error)

  const failure = refusal && toSaveFailure(refusal)

  if (failure === 'invalid-request') {
    return renderSetupError(h, code, status, revision, saveProblemMessage)
  }

  if (failure === 'other') {
    return renderSetupError(
      h,
      code,
      status,
      revision,
      grantSetupNotSavedMessage
    )
  }

  return respondToSaveError(request, h, code, error)
}

export const saveGrantSettingsRoute: ServerRoute = {
  method: 'POST',
  path: '/grant-ops/grants/{code}/admin/settings',
  options: {
    validate: {
      params: Joi.object({ code: Joi.string().required() }),
      payload: Joi.object({ status: Joi.any(), revision: Joi.any() }).unknown(
        false
      )
    }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as { code: string }
    const { status, revision: field } = request.payload as {
      status?: unknown
      revision?: string
    }
    const revision = toGasRevision(field)
    try {
      if (status !== 'open' && status !== 'closed') {
        return await renderSetupError(
          h,
          code,
          status,
          revision,
          'Select whether the grant is open or closed'
        )
      }
      await saveGrantSettingsUseCase(code, status === 'open', revision)
      request.yar.flash(allowListSavedKey, 'Grant setup saved')
      request.yar.flash(allowListActiveTabKey, 'grant-setup')
      return h.redirect(toAdminHref(code)).code(303)
    } catch (error) {
      return await respondToSaveFailure(
        request,
        h,
        code,
        status,
        revision,
        error
      )
    }
  }
}
