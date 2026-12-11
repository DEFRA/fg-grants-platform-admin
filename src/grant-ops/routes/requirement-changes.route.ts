import Boom from '@hapi/boom'
import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { getRequirementChangesUseCase } from '../use-cases/get-requirements.use-case.ts'
import {
  toChangesPageHref,
  toRequirementChangesPage
} from '../view-models/requirement-changes.view-model.ts'
import {
  respondRolesUnavailable,
  seeOther,
  toViewHref
} from '../view-models/requirement-responses.view-model.ts'
import type { ApplicationParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  applicationParams,
  changesPageParams,
  notFoundForUnknownPath,
  requirementsPath
} from '../view-models/requirement-route-input.view-model.ts'
import { toRequirementsHref } from '../view-models/requirements-chrome.view-model.ts'

const viewChanges = async (
  request: Request,
  h: ResponseToolkit,
  page: number
) => {
  const params = request.params as unknown as ApplicationParams
  const { code, clientRef } = params
  const outcome = await getRequirementChangesUseCase({ code, clientRef }, page)

  if (outcome.kind === 'roles-unavailable') {
    return respondRolesUnavailable(h)
  }

  if (outcome.kind === 'not-found') {
    throw Boom.notFound()
  }

  return h.view(
    'requirement-changes',
    toRequirementChangesPage(
      code,
      clientRef,
      outcome.page,
      toViewHref(request, params)
    )
  )
}

export const viewRequirementChangesRoute: ServerRoute = {
  method: 'GET',
  path: `${requirementsPath}/changes`,
  options: { validate: { params: applicationParams } },
  handler: (request: Request, h: ResponseToolkit) => viewChanges(request, h, 1)
}

export const viewRequirementChangesPageRoute: ServerRoute = {
  method: 'GET',
  path: `${requirementsPath}/changes/{page}`,
  options: {
    validate: {
      params: changesPageParams,
      failAction: notFoundForUnknownPath
    }
  },
  handler(request: Request, h: ResponseToolkit) {
    const { code, clientRef, page } =
      request.params as unknown as ApplicationParams & { page: number }

    return page === 1
      ? h
          .redirect(toChangesPageHref(toRequirementsHref(code, clientRef), 1))
          .code(seeOther)
      : viewChanges(request, h, page)
  }
}
