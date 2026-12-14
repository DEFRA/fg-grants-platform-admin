import Boom from '@hapi/boom'
import type { Request, ResponseToolkit } from '@hapi/hapi'

import { getGrantNameUseCase } from '../use-cases/grant-name.use-case.ts'
import type { GasRefusal } from '../use-cases/gas-refusal.ts'
import { toGasRefusal } from '../use-cases/gas-refusal.ts'
import {
  describeSaveFailure,
  toSaveFailure
} from '../use-cases/save-failure.ts'
import { noPermissionPage } from './no-permission-page.view-model.ts'
import {
  allowListActiveTabKey,
  settingsChangedKey,
  settingsChangedNotice,
  toAdminHref
} from './allow-list-page.view-model.ts'
import {
  saveFailedStatusCode,
  toSaveFailedPage
} from './save-failed-page.view-model.ts'

const seeOther = 303

export const refuseAdministration = () =>
  Boom.forbidden('You do not have access to administration for this grant')

export const respondToServiceProblem = async (
  request: Request,
  h: ResponseToolkit,
  code: string,
  error: unknown
) => {
  request.logger.error(describeSaveFailure(code, request.info.id, error))

  return h
    .view(
      'save-failed',
      toSaveFailedPage(code, await getGrantNameUseCase(code))
    )
    .code(saveFailedStatusCode)
}

const respondToNoPermission = (request: Request, h: ResponseToolkit) => {
  request.logger.warn(`Refused ${request.path}: no administration access`)

  return h
    .view('no-permission', noPermissionPage)
    .code(noPermissionPage.heading)
}

/** A stale save goes back to the Grant setup tab with a notice. */
const redirectToChangedNotice = (
  request: Request,
  h: ResponseToolkit,
  code: string
) => {
  request.yar.flash(settingsChangedKey, settingsChangedNotice)
  request.yar.flash(allowListActiveTabKey, 'grant-setup')

  return h.redirect(toAdminHref(code)).code(seeOther)
}

/**
 * What every grant-settings save answers the same way, whichever form sent
 * it. Undefined when the refusal is for the page itself to explain.
 */
export const respondToSaveRefusal = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  refusal: GasRefusal
) => {
  switch (toSaveFailure(refusal)) {
    case 'changed':
      return redirectToChangedNotice(request, h, code)
    case 'forbidden':
      return respondToNoPermission(request, h)
    case 'not-found':
      throw Boom.notFound()
    default:
      return undefined
  }
}

/** A failure that isn't a refusal the page explains (a 5xx, or no answer at all): nothing was saved. */
export const respondToSaveError = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  error: unknown
) => {
  const refusal = toGasRefusal(error)

  return (
    (refusal && respondToSaveRefusal(request, h, code, refusal)) ??
    respondToServiceProblem(request, h, code, error)
  )
}
