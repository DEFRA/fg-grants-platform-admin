import type { Request, ResponseObject, ResponseToolkit } from '@hapi/hapi'

import type {
  RequirementRefusal,
  RequirementWriteOutcome
} from '../use-cases/submit-requirement.use-case.ts'
import type {
  NotAddedNotice,
  RequirementChangeKind,
  RequirementChangeNotice
} from './requirement-banners.view-model.ts'
import {
  toRequirementChangeKey,
  toRefusedKind
} from './requirement-banners.view-model.ts'
import type {
  ApplicationParams,
  RequirementParams
} from './requirement-route-input.view-model.ts'
import {
  toRequirementHref,
  toRequirementsHref
} from './requirements-chrome.view-model.ts'
import {
  toRememberedViewHref,
  toViewSessionKey
} from './requirements-view.view-model.ts'
import {
  rolesUnavailablePage,
  rolesUnavailableStatusCode
} from './roles-unavailable-page.view-model.ts'

/** See other: a reload of the page a write lands on never sends the write again. */
export const seeOther = 303

export const respondRolesUnavailable = (h: ResponseToolkit) =>
  h
    .view('roles-unavailable', rolesUnavailablePage)
    .code(rolesUnavailableStatusCode)

export const toViewHref = (
  request: Request,
  { code, clientRef }: ApplicationParams
) =>
  toRememberedViewHref(
    toRequirementsHref(code, clientRef),
    request.yar.get(toViewSessionKey(code, clientRef))
  )

export const redirectToView = (
  request: Request,
  h: ResponseToolkit,
  params: ApplicationParams
) => h.redirect(toViewHref(request, params)).code(seeOther)

export const flashAndRedirect = (
  request: Request,
  h: ResponseToolkit,
  params: RequirementParams,
  kind: RequirementChangeKind,
  extra: Omit<RequirementChangeNotice, 'kind' | 'requirementId'> = {}
) => {
  request.yar.flash(toRequirementChangeKey(params.code, params.clientRef), {
    kind,
    requirementId: params.requirementId,
    ...extra
  })

  return redirectToView(request, h, params)
}

export const flashNotAdded = (
  request: Request,
  h: ResponseToolkit,
  params: ApplicationParams,
  refusal: Omit<NotAddedNotice, 'kind'>
) => {
  const notice: NotAddedNotice = { kind: 'not-added', ...refusal }

  request.yar.flash(
    toRequirementChangeKey(params.code, params.clientRef),
    notice
  )

  return redirectToView(request, h, params)
}

/** A change page that isn't offered goes back to the requirement, saying nothing: nothing was attempted. */
export const redirectToRequirement = (
  h: ResponseToolkit,
  { code, clientRef, requirementId }: RequirementParams
) =>
  h
    .redirect(
      toRequirementHref(toRequirementsHref(code, clientRef), requirementId)
    )
    .code(seeOther)

export const respondToWrite = <P>(
  request: Request,
  h: ResponseToolkit,
  params: RequirementParams,
  kind: RequirementChangeKind,
  outcome: RequirementWriteOutcome<P>,
  viewRefused: (refusal: RequirementRefusal<P>) => ResponseObject
) => {
  switch (outcome.kind) {
    case 'saved':
      return flashAndRedirect(
        request,
        h,
        { ...params, requirementId: outcome.requirementId },
        kind,
        {
          splitRequirementId: outcome.splitRequirementId,
          remainingRequirementId: outcome.remainingRequirementId
        }
      )
    case 'unchanged':
      return redirectToView(request, h, params)
    case 'refused':
      return viewRefused(outcome.refusal)
    case 'locked':
      return flashAndRedirect(request, h, params, toRefusedKind(kind), {
        reason: 'locked'
      })
    case 'unavailable':
      return flashAndRedirect(request, h, params, toRefusedKind(kind), {
        reason: outcome.reason
      })
    default:
      return respondRolesUnavailable(h)
  }
}
