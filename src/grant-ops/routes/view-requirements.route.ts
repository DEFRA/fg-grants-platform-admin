import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { getRequirementsUseCase } from '../use-cases/get-requirements.use-case.ts'
import {
  toRequirementChangeKey,
  toRequirementBanner
} from '../view-models/requirement-banners.view-model.ts'
import { respondRolesUnavailable } from '../view-models/requirement-responses.view-model.ts'
import type { ApplicationParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  applicationParams,
  requirementsPath
} from '../view-models/requirement-route-input.view-model.ts'
import { toRequirementsHref } from '../view-models/requirements-chrome.view-model.ts'
import { toRequirementsOverviewPage } from '../view-models/requirements-overview.view-model.ts'
import type { RequirementsView } from '../view-models/requirements-view.view-model.ts'
import {
  isSameView,
  requirementsViews,
  toRememberedView,
  toViewPath,
  toViewSessionKey
} from '../view-models/requirements-view.view-model.ts'

const rememberView = (
  request: Request,
  { code, clientRef }: ApplicationParams,
  view: RequirementsView
) => {
  const key = toViewSessionKey(code, clientRef)

  if (!isSameView(toRememberedView(request.yar.get(key)), view)) {
    request.yar.set(key, view)
  }
}

const toViewRoute = (view: RequirementsView): ServerRoute => ({
  method: 'GET',
  path: `${requirementsPath}${toViewPath(view)}`,
  options: { validate: { params: applicationParams } },
  async handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as ApplicationParams
    const { code, clientRef } = params
    const outcome = await getRequirementsUseCase(params, view)

    if (outcome.kind === 'roles-unavailable') {
      return respondRolesUnavailable(h)
    }

    rememberView(request, params, view)

    const [notice] = request.yar.flash(toRequirementChangeKey(code, clientRef))

    return h.view(
      'requirements',
      toRequirementsOverviewPage(
        code,
        clientRef,
        outcome.page,
        view,
        toRequirementBanner(
          notice,
          outcome.page,
          toRequirementsHref(code, clientRef)
        )
      )
    )
  }
})

export const viewRequirementsRoutes: ServerRoute[] =
  requirementsViews.map(toViewRoute)
