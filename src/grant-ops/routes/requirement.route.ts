import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { submitRequirementUseCase } from '../use-cases/submit-requirement.use-case.ts'
import { viewRequirementUseCase } from '../use-cases/view-requirement.use-case.ts'
import { toParameterValues } from '../view-models/requirement-form.view-model.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import {
  toNoteValue,
  toRevision
} from '../view-models/requirement-form-input.view-model.ts'
import { toRequirementPageView } from '../view-models/requirement-page.view-model.ts'
import {
  respondRolesUnavailable,
  respondToWrite,
  toViewHref
} from '../view-models/requirement-responses.view-model.ts'
import type { RequirementParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  notFoundForUnknownPath,
  requirementParams,
  requirementPath,
  requirementPayload
} from '../view-models/requirement-route-input.view-model.ts'

export const viewRequirementRoute: ServerRoute = {
  method: 'GET',
  path: requirementPath,
  options: {
    validate: {
      params: requirementParams,
      failAction: notFoundForUnknownPath
    }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as RequirementParams
    const outcome = await viewRequirementUseCase(params)

    return outcome.kind === 'page'
      ? h.view(
          'requirement',
          toRequirementPageView({
            ...params,
            detail: outcome.page,
            backHref: toViewHref(request, params)
          })
        )
      : respondRolesUnavailable(h)
  }
}

export const submitRequirementRoute: ServerRoute = {
  method: 'POST',
  path: requirementPath,
  options: {
    validate: {
      params: requirementParams,
      payload: requirementPayload,
      failAction: notFoundForUnknownPath
    }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as RequirementParams
    const form = request.payload as FormValues
    const backHref = toViewHref(request, params)

    const outcome = await submitRequirementUseCase({
      ...params,
      revision: toRevision(form.revision),
      parameterValues: toParameterValues(form),
      note: toNoteValue(form.note)
    })

    return respondToWrite(request, h, params, 'saved', outcome, (refusal) =>
      h
        .view(
          'requirement',
          toRequirementPageView({
            ...params,
            detail: refusal.page,
            backHref,
            submitted: { form, refusal }
          })
        )
        .code(refusal.statusCode)
    )
  }
}
