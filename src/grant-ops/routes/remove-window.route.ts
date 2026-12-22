import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import { toGasRefusal } from '../use-cases/gas-refusal.ts'
import { getGrantNameUseCase } from '../use-cases/grant-name.use-case.ts'
import {
  getGrantWindowUseCase,
  removeGrantWindowUseCase
} from '../use-cases/grant-settings.use-case.ts'
import {
  allowListActiveTabKey,
  allowListSavedKey,
  saveProblemMessage,
  toAdminHref
} from '../view-models/allow-list-page.view-model.ts'
import {
  toRemoveWindowPage,
  toWindowRemovedNotice,
  windowNotRemovedMessage
} from '../view-models/remove-window.view-model.ts'
import {
  respondToSaveError,
  respondToSaveRefusal,
  respondToWindowReadFailure
} from '../view-models/save-responses.view-model.ts'
import { toGasRevision } from '../view-models/settings-revision.view-model.ts'

const path = '/grant-ops/grants/{code}/admin/windows/{windowId}/remove'
const params = Joi.object({
  code: Joi.string().required(),
  windowId: Joi.string().required()
})
const maxNameLength = 400
const payload = Joi.object({
  revision: Joi.any(),
  name: Joi.string().allow('').max(maxNameLength)
}).unknown(false)
const seeOther = 303
const badRequest = 400

type RemoveParams = { code: string; windowId: string }

const renderConfirmation = async (
  request: Request,
  h: ResponseToolkit,
  { code, windowId }: RemoveParams,
  notSaved?: string
) => {
  try {
    const { revision, window } = await getGrantWindowUseCase(code, windowId)

    return h
      .view(
        'remove-window',
        toRemoveWindowPage(code, await getGrantNameUseCase(code), window, {
          revision,
          notSaved
        })
      )
      .code(notSaved ? badRequest : 200)
  } catch (error) {
    return respondToWindowReadFailure(request, h, error)
  }
}

export const viewRemoveWindowRoute: ServerRoute = {
  method: 'GET',
  path,
  options: { validate: { params } },
  handler: (request: Request, h: ResponseToolkit) =>
    renderConfirmation(request, h, request.params as RemoveParams)
}

export const removeWindowRoute: ServerRoute = {
  method: 'POST',
  path,
  options: { validate: { params, payload } },
  async handler(request: Request, h: ResponseToolkit) {
    const target = request.params as RemoveParams
    const { code, windowId } = target
    const { revision: field, name = '' } = request.payload as {
      revision?: string
      name?: string
    }

    try {
      await removeGrantWindowUseCase(code, windowId, toGasRevision(field))
    } catch (error) {
      const refusal = toGasRefusal(error)

      if (!refusal) {
        return respondToSaveError(request, h, code, error)
      }

      return (
        respondToSaveRefusal(request, h, code, refusal) ??
        renderConfirmation(
          request,
          h,
          target,
          refusal.statusCode === badRequest && !refusal.errorCode
            ? saveProblemMessage
            : windowNotRemovedMessage
        )
      )
    }

    request.yar.flash(allowListSavedKey, toWindowRemovedNotice(name))
    request.yar.flash(allowListActiveTabKey, 'grant-setup')

    return h.redirect(toAdminHref(code)).code(seeOther)
  }
}
