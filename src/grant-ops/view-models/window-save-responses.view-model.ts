import type { Request, ResponseToolkit } from '@hapi/hapi'

import { toGasRefusal } from '../use-cases/gas-refusal.ts'
import { toSaveFailure } from '../use-cases/save-failure.ts'
import { saveProblemMessage } from './allow-list-page.view-model.ts'
import {
  respondToSaveError,
  respondToSaveRefusal
} from './save-responses.view-model.ts'
import type { WindowFormError } from './window-form.view-model.ts'
import {
  toGasWindowErrors,
  windowNotSavedMessage
} from './window-form.view-model.ts'

const badRequest = 400
const validationFailed = 'GRANT_WINDOW_VALIDATION_FAILED'

/**
 * How a refused add or change of a window is answered. It answers by itself
 * a failure that is not a refusal, GAS naming fields (shown against them), and
 * the refusals every grant-settings save answers the same way (a stale save, no
 * permission, a missing window). Only the remaining refusals reach `render`,
 * for the form to explain as a whole.
 */
export const respondToWindowRefusal = (
  request: Request,
  h: ResponseToolkit,
  code: string,
  error: unknown,
  render: (feedback: {
    errors?: WindowFormError[]
    notSaved?: string
  }) => unknown
) => {
  const refusal = toGasRefusal(error)

  if (!refusal) {
    return respondToSaveError(request, h, code, error)
  }

  const errors =
    refusal.statusCode === badRequest && refusal.errorCode === validationFailed
      ? toGasWindowErrors(refusal.body)
      : []

  if (errors.length > 0) {
    return render({ errors })
  }

  return (
    respondToSaveRefusal(request, h, code, refusal) ??
    render({
      notSaved:
        toSaveFailure(refusal) === 'invalid-request'
          ? saveProblemMessage
          : windowNotSavedMessage
    })
  )
}
