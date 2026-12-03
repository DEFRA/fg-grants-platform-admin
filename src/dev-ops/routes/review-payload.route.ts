import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import { config } from '../../common/config.ts'
import { formMaxBytes } from '../use-cases/edit-payload-command.ts'
import type { PayloadSubmission } from '../use-cases/edit-payload-step.ts'
import { shellCatalogue } from '../use-cases/shell-catalogue.ts'
import { reviewPayloadUseCase } from '../use-cases/review-payload.use-case.ts'
import { eventAddress, toEventKey } from '../view-models/event-address.ts'
import {
  eventPageCache,
  isProduction,
  toEventPage,
  toEventStatusCode,
  toSubmissionAsks
} from '../view-models/event-page.view-model.ts'
import { fromMax } from '../view-models/record-filters.ts'
import { timesOf } from '../view-models/times.ts'

/** As the save route bounds it. */
const noteMax = 2000

interface ReviewPayload {
  text: string
  revision: number
  back: string
  step?: string
  note: string
}

/**
 * Review changes, and Back to editing. Nothing is written, so the answer is
 * the page itself rather than a redirect: the text the operator typed goes
 * back to them in the page body, never in a url or the session. A refresh
 * asks to post it again, which is harmless.
 *
 * No CSRF token and no `options.auth`, for the reasons the redrive route
 * spells out.
 */
export const reviewPayloadRoute: ServerRoute = {
  method: 'POST',
  path: '/dev-ops/events/{service}/{box}/{id}/payload/review',
  options: {
    cache: eventPageCache,
    payload: { maxBytes: formMaxBytes },
    validate: {
      params: Joi.object(eventAddress),
      // The text is not bounded here: a text over the bound is a sentence in
      // front of the editor, not a 400 in place of it.
      payload: Joi.object({
        text: Joi.string().allow('').default(''),
        revision: Joi.number().integer().min(0).required(),
        back: Joi.string().allow('').max(fromMax).default(''),
        step: Joi.string().valid('edit'),
        // Back to editing posts the save form, note and all, and the editor carries it on to the next review.
        note: Joi.string().allow('').max(noteMax).truncate().default('')
      })
    }
  },
  async handler(request: Request, h: ResponseToolkit) {
    const { text, revision, back, step, note } =
      request.payload as ReviewPayload
    const submission: PayloadSubmission = {
      text,
      revision,
      from: back,
      back: step === 'edit',
      note
    }
    const key = toEventKey(request.params as Record<string, string>)
    const review = await reviewPayloadUseCase(key, submission)
    const page = toEventPage({
      result: review.result,
      key,
      times: timesOf(request),
      catalogue: shellCatalogue(request),
      prod: isProduction(config.get('environmentLabel')),
      ...toSubmissionAsks(review, key, submission)
    })

    return h.view('events/event', page).code(toEventStatusCode(page))
  }
}
