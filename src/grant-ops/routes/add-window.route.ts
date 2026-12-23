import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'
import Joi from 'joi'

import {
  addGrantWindowUseCase,
  getGrantSettingsUseCase
} from '../use-cases/grant-settings.use-case.ts'
import {
  allowListActiveTabKey,
  allowListSavedKey,
  toAdminHref
} from '../view-models/allow-list-page.view-model.ts'
import { respondToAdministrationFailure } from '../view-models/save-responses.view-model.ts'
import { respondToWindowRefusal } from '../view-models/window-save-responses.view-model.ts'
import { toGasRevision } from '../view-models/settings-revision.view-model.ts'
import type {
  WindowFormError,
  WindowFormValues
} from '../view-models/window-form.view-model.ts'
import {
  readWindowForm,
  toAddWindowPage,
  toWindowAddedNotice
} from '../view-models/window-form.view-model.ts'

const path = '/grant-ops/grants/{code}/admin/windows/new'
const params = Joi.object({ code: Joi.string().required() })
const text = Joi.string().allow('')
const payload = Joi.object({
  name: text,
  opensAt: text,
  closesAt: text,
  revision: Joi.any()
}).unknown(false)
const seeOther = 303
const badRequest = 400

const emptyForm: WindowFormValues = { name: '', opensAt: '', closesAt: '' }

const renderForm = async (
  h: ResponseToolkit,
  code: string,
  options: {
    revision: unknown
    values: WindowFormValues
    errors?: WindowFormError[]
    notSaved?: string
  }
) =>
  h
    .view('add-window', toAddWindowPage(code, options))
    .code(options.errors?.length || options.notSaved ? badRequest : 200)

export const viewAddWindowRoute: ServerRoute = {
  method: 'GET',
  path,
  options: { validate: { params } },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as { code: string }

    try {
      const { revision } = await getGrantSettingsUseCase(code)

      return await renderForm(h, code, { revision, values: emptyForm })
    } catch (error) {
      return respondToAdministrationFailure(h, error)
    }
  }
}

export const addWindowRoute: ServerRoute = {
  method: 'POST',
  path,
  options: { validate: { params, payload } },
  async handler(request: Request, h: ResponseToolkit) {
    const { code } = request.params as { code: string }
    const { revision: field, ...typed } = request.payload as Partial<
      WindowFormValues & { revision: string }
    >
    const values = { ...emptyForm, ...typed }
    const revision = toGasRevision(field)
    const form = readWindowForm(values)

    if (form.kind === 'invalid') {
      return renderForm(h, code, { revision, values, errors: form.errors })
    }

    try {
      await addGrantWindowUseCase(code, form.window, revision)
    } catch (error) {
      return respondToWindowRefusal(request, h, code, error, (feedback) =>
        renderForm(h, code, { revision, values, ...feedback })
      )
    }

    request.yar.flash(allowListSavedKey, toWindowAddedNotice(form.window.name))
    request.yar.flash(allowListActiveTabKey, 'grant-setup')

    return h.redirect(toAdminHref(code)).code(seeOther)
  }
}
