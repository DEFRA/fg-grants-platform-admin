import Boom from '@hapi/boom'

import { insufficientScope } from '../../common/status-codes.ts'
import type {
  RequirementDetail,
  RequirementRefusalDetail,
  AddTemplatePage,
  NotAddableTemplate,
  RequirementWritten
} from '../repositories/requirements.repository.ts'
import {
  readNotAddableTemplate,
  readRequirementRefusal
} from '../repositories/requirements.repository.ts'

export type { FieldRefusal } from '../repositories/requirements.repository.ts'

export interface GasRefusal {
  statusCode: number
  message: string
  errorCode?: string
  /** The full response body GAS answered with, for callers that need more than message/errorCode. */
  body: unknown
}

export interface ConflictRefusal {
  kind: 'refusal'
  message: string
}

interface GasPayload {
  message?: string
  errorCode?: string
  [key: string]: unknown
}

interface GasError {
  output?: { statusCode?: number; payload?: GasPayload }
  data?: { payload?: GasPayload }
}

export const conflict = 409
const serviceUnavailable = 503

const gasErrorCodes = {
  AGREEMENT_NOT_EDITABLE: 'AGREEMENT_NOT_EDITABLE',
  CASEWORKING_ROLES_UNAVAILABLE: 'CASEWORKING_ROLES_UNAVAILABLE',
  CONCURRENT_MODIFICATION: 'CONCURRENT_MODIFICATION',
  CONFIGURATION_CHANGED: 'CONFIGURATION_CHANGED',
  ENTITLEMENT_CLAIMED: 'ENTITLEMENT_CLAIMED',
  GRANT_SETTINGS_CHANGED: 'GRANT_SETTINGS_CHANGED',
  REQUIREMENT_ALREADY_COVERED: 'REQUIREMENT_ALREADY_COVERED',
  REQUIREMENT_ALREADY_REMOVED: 'REQUIREMENT_ALREADY_REMOVED',
  REQUIREMENT_NOT_FOUND: 'REQUIREMENT_NOT_FOUND',
  REQUIREMENT_NOT_REMOVED: 'REQUIREMENT_NOT_REMOVED',
  REQUIREMENT_REVISION_CONFLICT: 'REQUIREMENT_REVISION_CONFLICT',
  REQUIREMENT_TEMPLATE_NOT_ADDABLE: 'REQUIREMENT_TEMPLATE_NOT_ADDABLE',
  REQUIREMENTS_ACCESS_DENIED: 'REQUIREMENTS_ACCESS_DENIED'
} as const

const refusedMessage = 'The backend refused the request.'

const asGasError = (error: unknown) => (error ?? {}) as GasError

const isRefusal = (statusCode?: number): statusCode is number =>
  statusCode != null && statusCode >= 400 && statusCode <= 499

const readBodyPayload = ({ data }: GasError): GasPayload => data?.payload ?? {}

const readBoomPayload = ({ output }: GasError): GasPayload =>
  output?.payload ?? {}

const readMessage = (error: GasError) =>
  readBodyPayload(error).message ??
  readBoomPayload(error).message ??
  refusedMessage

const readErrorCode = (error: GasError) =>
  readBodyPayload(error).errorCode ?? readBoomPayload(error).errorCode

/** The body payload if the transport carried one, falling back to Boom's own - whichever actually has content. */
const readBody = (error: GasError): unknown => {
  const bodyPayload = readBodyPayload(error)
  return Object.keys(bodyPayload).length > 0
    ? bodyPayload
    : readBoomPayload(error)
}

/** A 4xx from fg-gas-backend, read off the error `@hapi/wreck` throws for it; anything else is not a refusal. */
export const toGasRefusal = (error: unknown): GasRefusal | undefined => {
  const gasError = asGasError(error)
  const statusCode = gasError.output?.statusCode

  return isRefusal(statusCode)
    ? {
        statusCode,
        message: readMessage(gasError),
        errorCode: readErrorCode(gasError),
        body: readBody(gasError)
      }
    : undefined
}

/** A conflict for the page to explain; any other failure is thrown on. */
export const toConflictRefusal = (error: unknown): ConflictRefusal => {
  const refusal = toGasRefusal(error)

  if (refusal?.statusCode !== conflict) {
    throw error
  }

  return { kind: 'refusal', message: refusal.message }
}

/** The grant's configuration moved under the save: the same values may go through once the page has caught up. */
export const isConfigurationChange = (refusal: GasRefusal) =>
  refusal.errorCode === gasErrorCodes.CONFIGURATION_CHANGED

/** Someone else saved this grant's settings since the page was loaded. */
export const isSettingsChanged = (refusal: GasRefusal) =>
  refusal.statusCode === conflict &&
  refusal.errorCode === gasErrorCodes.GRANT_SETTINGS_CHANGED

/** Joi refused the request's shape (for example a missing or tampered revision): a 400 with no errorCode. */
export const isRequestShapeRefusal = (refusal: GasRefusal) =>
  refusal.statusCode === 400 && refusal.errorCode === undefined

/** GAS could not determine the operator's Caseworking roles: a 503 rather than a refusal, but one a page can explain. */
export const isCaseworkingRolesUnavailable = (error: unknown) => {
  const gasError = asGasError(error)

  return (
    gasError.output?.statusCode === serviceUnavailable &&
    readErrorCode(gasError) === gasErrorCodes.CASEWORKING_ROLES_UNAVAILABLE
  )
}

export const requirementsRoleRefusal = () => Boom.forbidden(insufficientScope)

export const refuseRequirementsAccessDenied = (error: unknown): void => {
  if (
    readErrorCode(asGasError(error)) ===
    gasErrorCodes.REQUIREMENTS_ACCESS_DENIED
  ) {
    throw requirementsRoleRefusal()
  }
}

export const isAgreementNotEditable = (refusal: GasRefusal) =>
  refusal.statusCode === conflict &&
  refusal.errorCode === gasErrorCodes.AGREEMENT_NOT_EDITABLE

export const isRevisionConflict = (refusal: GasRefusal) =>
  refusal.errorCode === gasErrorCodes.REQUIREMENT_REVISION_CONFLICT

export type RefusalReason =
  'locked' | 'covered' | 'stale' | 'restored' | 'busy' | 'gone'

const reasonsByCode: Partial<Record<string, RefusalReason>> = {
  [gasErrorCodes.AGREEMENT_NOT_EDITABLE]: 'locked',
  [gasErrorCodes.REQUIREMENT_ALREADY_COVERED]: 'covered',
  [gasErrorCodes.REQUIREMENT_REVISION_CONFLICT]: 'stale',
  [gasErrorCodes.REQUIREMENT_NOT_REMOVED]: 'restored',
  [gasErrorCodes.CONCURRENT_MODIFICATION]: 'busy',
  [gasErrorCodes.REQUIREMENT_ALREADY_REMOVED]: 'gone',
  [gasErrorCodes.REQUIREMENT_NOT_FOUND]: 'gone'
}

const isNotAddable = (refusal: GasRefusal | undefined) =>
  refusal?.errorCode === gasErrorCodes.REQUIREMENT_TEMPLATE_NOT_ADDABLE

/** A template GAS will not add, with how GAS names it if it is one the grant offers; undefined for any other error. */
export const toNotAddable = (
  error: unknown
): { template: NotAddableTemplate | null } | undefined => {
  const refusal = toGasRefusal(error)

  return isNotAddable(refusal)
    ? { template: readNotAddableTemplate(refusal?.body) }
    : undefined
}

const toRefusalReason = ({ errorCode }: GasRefusal): RefusalReason =>
  (errorCode && reasonsByCode[errorCode]) || 'gone'

export interface RequirementRefusal<P>
  extends GasRefusal, RequirementRefusalDetail<P> {
  reason: RefusalReason
}

export interface RequirementWriteSaved {
  kind: 'saved'
  requirementId: string
  splitRequirementId?: string
  remainingRequirementId?: string
}

export type RequirementWriteOutcome<P> =
  | RequirementWriteSaved
  | { kind: 'unchanged' }
  | { kind: 'locked' }
  | {
      kind: 'unavailable'
      reason: RefusalReason
      template?: NotAddableTemplate | null
    }
  | { kind: 'refused'; refusal: RequirementRefusal<P> }
  | { kind: 'roles-unavailable' }

/** The operator can put these right on the form; any other refusal means the change no longer applies. */
const isAnswerable = (refusal: RequirementRefusal<unknown>) =>
  refusal.fieldErrors.length > 0 || isRevisionConflict(refusal)

const toUnavailable = <P>(refusal: GasRefusal): RequirementWriteOutcome<P> => ({
  kind: 'unavailable',
  reason: toRefusalReason(refusal),
  ...(isNotAddable(refusal) && {
    template: readNotAddableTemplate(refusal.body)
  })
})

const toPageOutcome = <P extends RequirementDetail | AddTemplatePage>(
  error: unknown,
  refusal: GasRefusal | undefined
): RequirementWriteOutcome<P> => {
  const detail = refusal && readRequirementRefusal<P>(refusal.body)
  const answerable = detail && {
    ...refusal,
    ...detail,
    reason: toRefusalReason(refusal)
  }

  if (answerable && isAnswerable(answerable)) {
    return { kind: 'refused', refusal: answerable }
  }

  if (refusal && (detail || refusal.statusCode === conflict)) {
    return toUnavailable(refusal)
  }

  throw error
}

const toRequirementWriteOutcome = <
  P extends RequirementDetail | AddTemplatePage
>(
  error: unknown
): RequirementWriteOutcome<P> => {
  if (isCaseworkingRolesUnavailable(error)) {
    return { kind: 'roles-unavailable' }
  }

  refuseRequirementsAccessDenied(error)

  const refusal = toGasRefusal(error)

  return refusal && isAgreementNotEditable(refusal)
    ? { kind: 'locked' }
    : toPageOutcome<P>(error, refusal)
}

export const requirementSaved = ({
  requirementId
}: RequirementWritten): RequirementWriteSaved => ({
  kind: 'saved',
  requirementId
})

export const toRequirementDetailOutcome = (
  error: unknown
): RequirementWriteOutcome<RequirementDetail> =>
  toRequirementWriteOutcome<RequirementDetail>(error)

export const toAddTemplatePageOutcome = (
  error: unknown
): RequirementWriteOutcome<AddTemplatePage> =>
  toRequirementWriteOutcome<AddTemplatePage>(error)
