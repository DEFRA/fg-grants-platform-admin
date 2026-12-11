import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { chooseTemplateUseCase } from '../use-cases/choose-template.use-case.ts'
import { toChooseTemplatePageView } from '../view-models/add-requirement-page.view-model.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import { toChosenTemplate } from '../view-models/requirement-form-input.view-model.ts'
import {
  redirectToView,
  respondRolesUnavailable,
  seeOther,
  toViewHref
} from '../view-models/requirement-responses.view-model.ts'
import type { ApplicationParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  applicationParams,
  requirementPayload,
  requirementsPath
} from '../view-models/requirement-route-input.view-model.ts'
import {
  toAddTemplateHref,
  toRequirementsHref
} from '../view-models/requirements-chrome.view-model.ts'

const redirectToTemplate = (
  h: ResponseToolkit,
  { code, clientRef }: ApplicationParams,
  templateCode: string
) =>
  h
    .redirect(
      toAddTemplateHref(toRequirementsHref(code, clientRef), templateCode)
    )
    .code(seeOther)

const chooseTemplate = async (
  request: Request,
  h: ResponseToolkit,
  params: ApplicationParams,
  chosenNothing: boolean
) => {
  const outcome = await chooseTemplateUseCase(params)

  switch (outcome.kind) {
    case 'page':
      return h
        .view(
          'add-choose',
          toChooseTemplatePageView(
            params.code,
            params.clientRef,
            outcome.page,
            toViewHref(request, params),
            chosenNothing
          )
        )
        .code(chosenNothing ? 422 : 200)
    case 'only':
      return redirectToTemplate(h, params, outcome.templateCode)
    case 'none':
      return redirectToView(request, h, params)
    default:
      return respondRolesUnavailable(h)
  }
}

export const viewChooseTemplateRoute: ServerRoute = {
  method: 'GET',
  path: `${requirementsPath}/add`,
  options: { validate: { params: applicationParams } },
  handler: (request: Request, h: ResponseToolkit) =>
    chooseTemplate(
      request,
      h,
      request.params as unknown as ApplicationParams,
      false
    )
}

/** A template chosen goes straight on to its details, asking GAS nothing; none chosen asks again. */
export const chooseTemplateRoute: ServerRoute = {
  method: 'POST',
  path: `${requirementsPath}/add`,
  options: {
    validate: { params: applicationParams, payload: requirementPayload }
  },
  handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as ApplicationParams
    const chosen = toChosenTemplate(request.payload as FormValues)

    return chosen
      ? redirectToTemplate(h, params, chosen)
      : chooseTemplate(request, h, params, true)
  }
}
