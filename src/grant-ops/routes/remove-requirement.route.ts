import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { removeRequirementUseCase } from '../use-cases/remove-requirement.use-case.ts'
import { viewRemoveRequirementUseCase } from '../use-cases/view-remove-requirement.use-case.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import {
  toNoteValue,
  toRemovalSubjectRefs,
  toRevision
} from '../view-models/requirement-form-input.view-model.ts'
import { toRemovePageView } from '../view-models/remove-requirement-page.view-model.ts'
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

const removePath = `${requirementPath}/remove`

export const viewRemoveRequirementRoute: ServerRoute = {
  method: 'GET',
  path: removePath,
  options: {
    validate: {
      params: requirementParams,
      failAction: notFoundForUnknownPath
    }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const params = request.params as unknown as RequirementParams
    const outcome = await viewRemoveRequirementUseCase(params)

    if (outcome.kind === 'roles-unavailable') {
      return respondRolesUnavailable(h)
    }

    return outcome.kind === 'page'
      ? h.view(
          'remove-requirement',
          toRemovePageView({ ...params, detail: outcome.page })
        )
      : redirectToRequirement(h, params)
  }
}

export const removeRequirementRoute: ServerRoute = {
  method: 'POST',
  path: removePath,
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

    const outcome = await removeRequirementUseCase({
      ...params,
      revision: toRevision(form.revision),
      subjectRefs: toRemovalSubjectRefs(form),
      note: toNoteValue(form.note)
    })

    return respondToWrite(request, h, params, 'removed', outcome, (refusal) =>
      h
        .view(
          'remove-requirement',
          toRemovePageView({
            ...params,
            detail: refusal.page,
            submitted: { form, refusal }
          })
        )
        .code(refusal.statusCode)
    )
  }
}
