import Boom from '@hapi/boom'
import type { Request, ResponseToolkit } from '@hapi/hapi'

import { getGrantNameUseCase } from '../use-cases/grant-name.use-case.ts'
import type { GasRefusal } from '../use-cases/gas-refusal.ts'
import {
  isCaseworkingRolesUnavailable,
  toGasRefusal
} from '../use-cases/gas-refusal.ts'
import {
  describeReadFailure,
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
  rolesUnavailablePage,
  rolesUnavailableStatusCode
} from './roles-unavailable-page.view-model.ts'
import {
  saveFailedStatusCode,
  toReadFailedPage,
  toSaveFailedPage
} from './save-failed-page.view-model.ts'

const seeOther = 303
const forbidden = 403
const notFound = 404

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

export const respondToNoPermission = (request: Request, h: ResponseToolkit) => {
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

const respondToRolesUnavailable = (h: ResponseToolkit) =>
  h
    .view('roles-unavailable', rolesUnavailablePage)
    .code(rolesUnavailableStatusCode)

/**
 * A failure that isn't a refusal the page explains: nothing was saved. GAS
 * unable to tell the operator's roles gets its own page; a 5xx, or no answer
 * at all, gets the service problem page.
 */
export const respondToSaveError = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  error: unknown
) => {
  if (isCaseworkingRolesUnavailable(error)) {
    return respondToRolesUnavailable(h)
  }

  const refusal = toGasRefusal(error)

  return (
    (refusal && respondToSaveRefusal(request, h, code, refusal)) ??
    respondToServiceProblem(request, h, code, error)
  )
}

/** GAS refuses administration with a 403, and answers a 503 naming the roles lookup when it cannot tell. */
export const respondToAdministrationFailure = (
  h: ResponseToolkit,
  error: unknown
) => {
  if (isCaseworkingRolesUnavailable(error)) {
    return respondToRolesUnavailable(h)
  }

  if (toGasRefusal(error)?.statusCode === forbidden) {
    throw refuseAdministration()
  }

  throw error
}

/**
 * A failed read of the Grant setup tab: no admin role is the no-permission
 * page, and a failure that is not a refusal, a 5xx or no answer at all, is the
 * service problem page. Any other refusal is as for any administration read.
 */
export const respondToSetupReadFailure = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  error: unknown
) => {
  if (isCaseworkingRolesUnavailable(error)) {
    return respondToAdministrationFailure(h, error)
  }

  const refusal = toGasRefusal(error)

  if (refusal?.statusCode === forbidden) {
    return respondToNoPermission(request, h)
  }

  if (refusal) {
    return respondToAdministrationFailure(h, error)
  }

  request.logger.error(describeReadFailure(code, request.info.id, error))

  return h.view('save-failed', toReadFailedPage()).code(saveFailedStatusCode)
}

/**
 * A failed read of one window: gone is "Page not found", no admin role is the
 * no-permission page, and anything else is as for any administration read.
 */
export const respondToWindowReadFailure = (
  request: Request,
  h: ResponseToolkit,
  error: unknown
) => {
  const status = toGasRefusal(error)?.statusCode

  if (status === notFound) {
    throw Boom.notFound()
  }

  return status === forbidden
    ? respondToNoPermission(request, h)
    : respondToAdministrationFailure(h, error)
}
