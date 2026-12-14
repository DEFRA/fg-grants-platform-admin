import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { restoreRequirementUseCase } from '../use-cases/restore-requirement.use-case.ts'
import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import {
  toNoteValue,
  toRevision
} from '../view-models/requirement-form-input.view-model.ts'
import { toRequirementPageView } from '../view-models/requirement-page.view-model.ts'
import {
  flashAndRedirect,
  redirectToRequirement,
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

const restorePath = `${requirementPath}/restore`

/** A refused reason leaves the browser on the restore URL; opening it again goes to the requirement's page, where the button is. */
export const viewRestoreRequirementRoute: ServerRoute = {
  method: 'GET',
  path: restorePath,
  options: {
    validate: {
      params: requirementParams,
      failAction: notFoundForUnknownPath
    }
  },
  handler(request: Request, h: ResponseToolkit) {
    return redirectToRequirement(
      h,
      request.params as unknown as RequirementParams
    )
  }
}

/** The button on a removed requirement's page: a refused reason shows that page again; any other refusal goes back to the overview. */
export const restoreRequirementRoute: ServerRoute = {
  method: 'POST',
  path: restorePath,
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

    const outcome = await restoreRequirementUseCase({
      ...params,
      revision: toRevision(form.revision),
      note: toNoteValue(form.note)
    })

    return respondToWrite(request, h, params, 'restored', outcome, (refusal) =>
      refusal.fieldErrors.length > 0 && refusal.page.requirement.canRestore
        ? h
            .view(
              'requirement',
              toRequirementPageView({
                ...params,
                detail: refusal.page,
                backHref: toViewHref(request, params),
                submitted: { form, refusal }
              })
            )
            .code(refusal.statusCode)
        : flashAndRedirect(request, h, params, 'not-restored', {
            reason: refusal.reason
          })
    )
  }
}
