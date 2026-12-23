import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import {
  changeGrantWindowUseCase,
  getGrantWindowUseCase
} from '../use-cases/grant-settings.use-case.ts'
import {
  allowListActiveTabKey,
  allowListSavedKey,
  toAdminHref
} from '../view-models/allow-list-page.view-model.ts'
import {
  toChangeWindowPage,
  toWindowChangedNotice,
  toWindowFormValues
} from '../view-models/change-window.view-model.ts'
import { respondToWindowReadFailure } from '../view-models/save-responses.view-model.ts'
import { toGasRevision } from '../view-models/settings-revision.view-model.ts'
import type {
  WindowFormError,
  WindowFormValues
} from '../view-models/window-form.view-model.ts'
import { readWindowForm } from '../view-models/window-form.view-model.ts'
import { respondToWindowRefusal } from '../view-models/window-save-responses.view-model.ts'

const path = '/grant-ops/grants/{code}/admin/windows/{windowId}/change'
const params = Joi.object({
  code: Joi.string().required(),
  windowId: Joi.string().required()
})
const text = Joi.string().allow('')
const payload = Joi.object({
  name: text,
  opensAt: text,
  closesAt: text,
  revision: Joi.any()
}).unknown(false)
const seeOther = 303
const badRequest = 400

type ChangeParams = { code: string; windowId: string }

const emptyForm: WindowFormValues = { name: '', opensAt: '', closesAt: '' }

/** The heading and status come from GAS as the window is now; the values are the admin's. */
const renderForm = async (
  request: Request,
  h: ResponseToolkit,
  { code, windowId }: ChangeParams,
  options: {
    revision?: unknown
    values?: WindowFormValues
    errors?: WindowFormError[]
    notSaved?: string
  }
) => {
  try {
    const { revision, window } = await getGrantWindowUseCase(code, windowId)
    const failed = Boolean(options.errors?.length || options.notSaved)

    return h
      .view(
        'change-window',
        toChangeWindowPage(code, window, {
          ...options,
          revision: 'revision' in options ? options.revision : revision,
          values: options.values ?? toWindowFormValues(window)
        })
      )
      .code(failed ? badRequest : 200)
  } catch (error) {
    return respondToWindowReadFailure(request, h, error)
  }
}

export const viewChangeWindowRoute: ServerRoute = {
  method: 'GET',
  path,
  options: { validate: { params } },
  handler: (request: Request, h: ResponseToolkit) =>
    renderForm(request, h, request.params as ChangeParams, {})
}

export const changeWindowRoute: ServerRoute = {
  method: 'POST',
  path,
  options: { validate: { params, payload } },
  async handler(request: Request, h: ResponseToolkit) {
    const target = request.params as ChangeParams
    const { code, windowId } = target
    const { revision: field, ...typed } = request.payload as Partial<
      WindowFormValues & { revision: string }
    >
    const values = { ...emptyForm, ...typed }
    const revision = toGasRevision(field)
    const form = readWindowForm(values)

    if (form.kind === 'invalid') {
      return renderForm(request, h, target, {
        revision,
        values,
        errors: form.errors
      })
    }

    try {
      await changeGrantWindowUseCase(code, windowId, form.window, revision)
    } catch (error) {
      return respondToWindowRefusal(request, h, code, error, (feedback) =>
        renderForm(request, h, target, { revision, values, ...feedback })
      )
    }

    request.yar.flash(
      allowListSavedKey,
      toWindowChangedNotice(form.window.name)
    )
    request.yar.flash(allowListActiveTabKey, 'grant-setup')

    return h.redirect(toAdminHref(code)).code(seeOther)
  }
}
