import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { addRequirementUseCase } from '../use-cases/add-requirement.use-case.ts'
import { viewAddRequirementUseCase } from '../use-cases/view-add-requirement.use-case.ts'
import { toAddPageView } from '../view-models/add-requirement-page.view-model.ts'
import { toParameterValues } from '../view-models/requirement-form.view-model.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import {
  toNoteValue,
  toSubjectRefs
} from '../view-models/requirement-form-input.view-model.ts'
import {
  flashAndRedirect,
  flashNotAdded,
  redirectToView,
  respondRolesUnavailable,
  toViewHref
} from '../view-models/requirement-responses.view-model.ts'
import type { ApplicationParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  addRequirementParams,
  requirementPayload,
  requirementsPath
} from '../view-models/requirement-route-input.view-model.ts'

interface AddParams extends ApplicationParams {
  templateCode: string
}

const addTemplatePath = `${requirementsPath}/add/{templateCode}`

const viewAddPage = async (
  request: Request,
  h: ResponseToolkit,
  params: AddParams
) => {
  const outcome = await viewAddRequirementUseCase(params)

  switch (outcome.kind) {
    case 'page':
      return h.view(
        'add-requirement',
        toAddPageView({
          ...params,
          page: outcome.page,
          viewHref: toViewHref(request, params)
        })
      )
    case 'not-addable':
      return flashNotAdded(request, h, params, {
        reason: 'gone',
        template: outcome.template
      })
    case 'roles-unavailable':
      return respondRolesUnavailable(h)
    default:
      return redirectToView(request, h, params)
  }
}

export const viewAddRequirementRoute: ServerRoute = {
  method: 'GET',
  path: addTemplatePath,
  options: { validate: { params: addRequirementParams } },
  handler: (request: Request, h: ResponseToolkit) =>
    viewAddPage(request, h, request.params as unknown as AddParams)
}

export const addRequirementRoute: ServerRoute = {
  method: 'POST',
  path: addTemplatePath,
  options: {
    validate: { params: addRequirementParams, payload: requirementPayload }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as AddParams
    const form = request.payload as FormValues

    const outcome = await addRequirementUseCase({
      code: params.code,
      clientRef: params.clientRef,
      templateCode: params.templateCode,
      subjectRefs: toSubjectRefs(form.subjectRefs),
      parameterValues: toParameterValues(form),
      note: toNoteValue(form.note)
    })

    switch (outcome.kind) {
      case 'saved':
        return flashAndRedirect(
          request,
          h,
          { ...params, requirementId: outcome.requirementId },
          'added'
        )
      case 'refused':
        return h
          .view(
            'add-requirement',
            toAddPageView({
              ...params,
              page: outcome.refusal.page,
              viewHref: toViewHref(request, params),
              submitted: { form, refusal: outcome.refusal }
            })
          )
          .code(outcome.refusal.statusCode)
      case 'unavailable':
        return flashNotAdded(request, h, params, {
          reason: outcome.reason,
          template: outcome.template ?? null
        })
      case 'roles-unavailable':
        return respondRolesUnavailable(h)
      default:
        return redirectToView(request, h, params)
    }
  }
}
