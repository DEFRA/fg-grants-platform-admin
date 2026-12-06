import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { splitRequirementUseCase } from '../use-cases/split-requirement.use-case.ts'
import { viewSplitRequirementUseCase } from '../use-cases/view-split-requirement.use-case.ts'
import { toParameterValues } from '../view-models/requirement-form.view-model.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import {
  toNoteValue,
  toRevision,
  toSubjectRefs
} from '../view-models/requirement-form-input.view-model.ts'
import { toSplitPageView } from '../view-models/split-requirement-page.view-model.ts'
import {
  redirectToRequirement,
  respondRolesUnavailable,
  respondToWrite
} from '../view-models/requirement-responses.view-model.ts'
import type { RequirementParams } from '../view-models/requirement-route-input.view-model.ts'
import {
  notFoundForUnknownPath,
  requirementParams,
  requirementPath,
  requirementPayload
} from '../view-models/requirement-route-input.view-model.ts'

const splitPath = `${requirementPath}/split`

const viewSplitPage = async (h: ResponseToolkit, params: RequirementParams) => {
  const outcome = await viewSplitRequirementUseCase(params)

  if (outcome.kind === 'roles-unavailable') {
    return respondRolesUnavailable(h)
  }

  return outcome.kind === 'page'
    ? h.view(
        'split-requirement',
        toSplitPageView({ ...params, detail: outcome.page })
      )
    : redirectToRequirement(h, params)
}

export const viewSplitRequirementRoute: ServerRoute = {
  method: 'GET',
  path: splitPath,
  options: {
    validate: {
      params: requirementParams,
      failAction: notFoundForUnknownPath
    }
  },
  handler: (request: Request, h: ResponseToolkit) =>
    viewSplitPage(h, request.params as unknown as RequirementParams)
}

export const splitRequirementRoute: ServerRoute = {
  method: 'POST',
  path: splitPath,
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

    const outcome = await splitRequirementUseCase({
      ...params,
      revision: toRevision(form.revision),
      subjectRefs: toSubjectRefs(form.subjectRefs),
      parameterValues: toParameterValues(form),
      note: toNoteValue(form.note)
    })

    return respondToWrite(request, h, params, 'split', outcome, (refusal) =>
      h
        .view(
          'split-requirement',
          toSplitPageView({
            ...params,
            detail: refusal.page,
            submitted: { form, refusal }
          })
        )
        .code(refusal.statusCode)
    )
  }
}
