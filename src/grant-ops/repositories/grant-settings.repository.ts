import Boom from '@hapi/boom'
import Joi from 'joi'

import { getFromGas, postToGas, putToGas } from '../../common/gas.ts'

export interface GrantWindowView {
  id: string
  name: string
  /** UTC instants, as GAS stores them. */
  opensAt: string
  closesAt: string
  status: 'upcoming' | 'open' | 'ended'
}

export interface GrantSettingsView {
  grantCode: string
  open: boolean
  /** Whole-grant revision the page was loaded at; GAS decides whether it still matches. */
  revision: number
  /** Earliest opening first. */
  windows: GrantWindowView[]
}

export interface GrantWindowDetail {
  revision: number
  window: GrantWindowView
}

export interface NewGrantWindow {
  name: string
  opensAt: string
  closesAt: string
}

const windowSchema = Joi.object({
  id: Joi.string().required(),
  name: Joi.string().required(),
  opensAt: Joi.string().isoDate().required(),
  closesAt: Joi.string().isoDate().required(),
  status: Joi.string().valid('upcoming', 'open', 'ended').required()
}).unknown(true)

const schema = Joi.object({
  grantCode: Joi.string().required(),
  open: Joi.boolean().strict().required(),
  revision: Joi.number().strict().integer().min(0).required(),
  // Until GAS returns windows everywhere, an answer without them has none.
  windows: Joi.array().items(windowSchema).default([])
})
  .unknown(true)
  .required()

const grantPath = (code: string) =>
  `/grant-admin/grants/${encodeURIComponent(code)}`

const pathFor = (code: string) => `${grantPath(code)}/settings`

const validate = (code: string, body: GrantSettingsView): GrantSettingsView => {
  const { error, value } = schema.validate(body, { convert: false })

  if (error || value.grantCode !== code) {
    throw Boom.badGateway('GAS returned invalid grant settings')
  }
  return value as GrantSettingsView
}

export const getGrantSettings = async (
  code: string
): Promise<GrantSettingsView> =>
  validate(code, await getFromGas<GrantSettingsView>(pathFor(code)))

export const saveGrantSettings = async (
  code: string,
  open: boolean,
  revision: unknown
): Promise<GrantSettingsView> =>
  validate(
    code,
    await putToGas<GrantSettingsView>(pathFor(code), {
      payload: { open, revision }
    })
  )

export const addGrantWindow = async (
  code: string,
  window: NewGrantWindow,
  revision: unknown
): Promise<GrantSettingsView> =>
  validate(
    code,
    await postToGas<GrantSettingsView>(`${grantPath(code)}/windows`, {
      payload: { ...window, revision }
    })
  )

const windowDetailSchema = Joi.object({
  revision: Joi.number().strict().integer().min(0).required(),
  window: windowSchema.required()
})
  .unknown(true)
  .required()

const windowPath = (code: string, windowId: string) =>
  `${grantPath(code)}/windows/${encodeURIComponent(windowId)}`

export const getGrantWindow = async (
  code: string,
  windowId: string
): Promise<GrantWindowDetail> => {
  const body = await getFromGas<GrantWindowDetail>(windowPath(code, windowId))

  if (
    windowDetailSchema.validate(body, { convert: false }).error ||
    body.window.id !== windowId
  ) {
    throw Boom.badGateway('GAS returned an invalid grant window')
  }

  return body
}

export const changeGrantWindow = async (
  code: string,
  windowId: string,
  window: NewGrantWindow,
  revision: unknown
): Promise<GrantSettingsView> =>
  validate(
    code,
    await putToGas<GrantSettingsView>(windowPath(code, windowId), {
      payload: { ...window, revision }
    })
  )

export const removeGrantWindow = async (
  code: string,
  windowId: string,
  revision: unknown
): Promise<GrantSettingsView> =>
  validate(
    code,
    await postToGas<GrantSettingsView>(`${windowPath(code, windowId)}/remove`, {
      payload: { revision }
    })
  )
