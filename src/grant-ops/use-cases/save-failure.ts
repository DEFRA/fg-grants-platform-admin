import { describeError } from '../../common/describe-error.ts'
import type { GasRefusal } from './gas-refusal.ts'
import { isRequestShapeRefusal, isSettingsChanged } from './gas-refusal.ts'

const forbidden = 403
const notFound = 404

export type SaveFailure =
  'changed' | 'forbidden' | 'not-found' | 'invalid-request' | 'other'

/** How a GAS refusal of a grant-settings save is answered, whichever form sent it. */
export const toSaveFailure = (refusal: GasRefusal): SaveFailure => {
  if (isSettingsChanged(refusal)) return 'changed'
  if (refusal.statusCode === forbidden) return 'forbidden'
  if (refusal.statusCode === notFound) return 'not-found'
  if (isRequestShapeRefusal(refusal)) return 'invalid-request'

  return 'other'
}

export const describeReadFailure = (
  grantCode: string,
  reference: string,
  error: unknown
) =>
  `Grant setup read failed (reference ${reference}) for grant ${grantCode}: ${describeError(error)}`

/** Only the name and message: the error can carry what the admin typed. */
export const describeSaveFailure = (
  grantCode: string,
  reference: string,
  error: unknown
) =>
  `Grant settings save failed (reference ${reference}) for grant ${grantCode}: ${describeError(error)}`
