import Boom from '@hapi/boom'
import Joi from 'joi'

export interface ApplicationParams {
  code: string
  clientRef: string
}

export interface RequirementParams extends ApplicationParams {
  requirementId: string
}

export const requirementsPath =
  '/grant-ops/grants/{code}/applications/{clientRef}/requirements'

export const requirementPath = `${requirementsPath}/{requirementId}`

/** Joi only bounds what a requirement route takes; GAS checks the values and the page shows what it refused. */
export const applicationParams = Joi.object({
  code: Joi.string().required(),
  clientRef: Joi.string().required()
})

export const requirementParams = applicationParams.keys({
  requirementId: Joi.string()
    .pattern(/^requirement:[1-9]\d*$/)
    .required()
})

export const changesPageParams = applicationParams.keys({
  page: Joi.number().integer().min(1).required()
})

export const addRequirementParams = applicationParams.keys({
  templateCode: Joi.string().required()
})

const fieldValue = Joi.string().allow('').max(10000)

export const requirementPayload = Joi.object().pattern(
  Joi.string().max(500),
  Joi.alternatives().try(fieldValue, Joi.array().items(fieldValue).max(500))
)

interface ValidationError {
  output?: { payload?: { validation?: { source?: string } } }
}

/** A path segment that cannot name a requirement or page is a page that does not exist; a bad form is still a bad request. */
export const notFoundForUnknownPath = (
  _request: unknown,
  _h: unknown,
  error?: Error
) => {
  const source = (error as ValidationError | undefined)?.output?.payload
    ?.validation?.source

  throw source === 'params' ? Boom.notFound() : error
}
