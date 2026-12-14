import Boom from '@hapi/boom'
import { bufferPage, requirementDetail } from '../test-fixtures.ts'
import type { GasRefusal } from './gas-refusal.ts'
import {
  isAgreementNotEditable,
  isCaseworkingRolesUnavailable,
  isConfigurationChange,
  isRevisionConflict,
  requirementSaved,
  toConflictRefusal,
  toGasRefusal,
  toRequirementDetailOutcome,
  toAddTemplatePageOutcome
} from './gas-refusal.ts'

const wreckError = (statusCode: number, payload?: object) =>
  Object.assign(new Error('Response Error'), {
    isBoom: true,
    output: { statusCode },
    data: payload ? { payload } : undefined
  })

describe('toGasRefusal', () => {
  test('reads the status and the message fg-gas-backend answered with', () => {
    expect(
      toGasRefusal(wreckError(409, { message: 'Already claimed' }))
    ).toEqual({
      statusCode: 409,
      message: 'Already claimed',
      errorCode: undefined,
      body: { message: 'Already claimed' }
    })
  })

  test("falls back to the error's own message", () => {
    expect(toGasRefusal(Boom.notFound('No such entitlement'))).toEqual({
      statusCode: 404,
      message: 'No such entitlement',
      body: {
        statusCode: 404,
        error: 'Not Found',
        message: 'No such entitlement'
      }
    })
  })

  test('says the backend refused when there is no message at all', () => {
    expect(toGasRefusal(wreckError(422))).toEqual({
      statusCode: 422,
      message: 'The backend refused the request.',
      body: {}
    })
  })

  test('treats a server failure or a non-http error as no refusal', () => {
    expect(toGasRefusal(wreckError(503, { message: 'down' }))).toBeUndefined()
    expect(toGasRefusal(new Error('socket hang up'))).toBeUndefined()
    expect(toGasRefusal(undefined)).toBeUndefined()
  })
})

describe('the error code fg-gas-backend answered with', () => {
  test('is kept on the refusal', () => {
    expect(
      toGasRefusal(
        wreckError(409, {
          message: 'It has a claim against it',
          errorCode: 'ENTITLEMENT_CLAIMED'
        })
      )
    ).toMatchObject({ errorCode: 'ENTITLEMENT_CLAIMED' })
  })

  test('keeps the full body alongside the error code, whatever shape it is', () => {
    const sbi = { key: 'sbi', label: 'SBI', value: 'bad', hint: '' }

    expect(
      toGasRefusal(
        wreckError(400, {
          sbi,
          crn: { key: 'crn', label: 'CRN', value: '', hint: '' },
          errorSummary: []
        })
      )
    ).toMatchObject({ body: { sbi } })
  })

  test('marks a configuration change as one to try again', () => {
    expect(
      isConfigurationChange({
        statusCode: 409,
        message: 'changed',
        errorCode: 'CONFIGURATION_CHANGED',
        body: {}
      })
    ).toBe(true)
    expect(
      isConfigurationChange({
        statusCode: 409,
        message: 'claimed',
        errorCode: 'ENTITLEMENT_CLAIMED',
        body: {}
      })
    ).toBe(false)
  })
})

describe('toConflictRefusal', () => {
  test('turns a conflict into a refusal for the page to explain', () => {
    expect(
      toConflictRefusal(wreckError(409, { message: 'Already claimed' }))
    ).toEqual({ kind: 'refusal', message: 'Already claimed' })
  })

  test('throws on anything that is not a conflict', () => {
    const notFound = wreckError(404, { message: 'missing' })

    expect(() => toConflictRefusal(notFound)).toThrow(notFound)
  })
})

describe('isCaseworkingRolesUnavailable', () => {
  test('is a 503 naming the roles lookup', () => {
    expect(
      isCaseworkingRolesUnavailable(
        wreckError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })
      )
    ).toBe(true)
  })

  test('is not any other 503', () => {
    expect(isCaseworkingRolesUnavailable(wreckError(503))).toBe(false)
    expect(
      isCaseworkingRolesUnavailable(
        wreckError(503, { errorCode: 'CONFIGURATION_UNAVAILABLE' })
      )
    ).toBe(false)
  })

  test('is not the roles error code on another status', () => {
    expect(
      isCaseworkingRolesUnavailable(
        wreckError(403, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })
      )
    ).toBe(false)
  })

  test('is not an error without a status', () => {
    expect(isCaseworkingRolesUnavailable(new Error('socket hang up'))).toBe(
      false
    )
  })
})

const refusalWith = (statusCode: number, errorCode: string): GasRefusal => ({
  statusCode,
  message: 'refused',
  errorCode,
  body: {}
})

describe('requirement refusals', () => {
  test('a 409 AGREEMENT_NOT_EDITABLE is a locked agreement', () => {
    expect(
      isAgreementNotEditable(refusalWith(409, 'AGREEMENT_NOT_EDITABLE'))
    ).toBe(true)
    expect(
      isAgreementNotEditable(refusalWith(422, 'AGREEMENT_NOT_EDITABLE'))
    ).toBe(false)
    expect(
      isAgreementNotEditable(refusalWith(409, 'REQUIREMENT_NOT_EDITABLE'))
    ).toBe(false)
  })

  test('a revision conflict is read from its error code', () => {
    expect(
      isRevisionConflict(refusalWith(412, 'REQUIREMENT_REVISION_CONFLICT'))
    ).toBe(true)
    expect(isRevisionConflict(refusalWith(412, 'SOMETHING_ELSE'))).toBe(false)
  })

  test('a write that went through is named by its requirement', () => {
    expect(
      requirementSaved({
        requirementId: 'requirement:2'
      })
    ).toEqual({ kind: 'saved', requirementId: 'requirement:2' })
  })

  test('a roles lookup failure is roles-unavailable', () => {
    expect(
      toRequirementDetailOutcome(
        wreckError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })
      )
    ).toEqual({ kind: 'roles-unavailable' })
  })

  test('GAS refusing the operator requirements access is a missing role', () => {
    expect(() =>
      toRequirementDetailOutcome(
        wreckError(403, { errorCode: 'REQUIREMENTS_ACCESS_DENIED' })
      )
    ).toThrow(
      expect.objectContaining({
        message: 'Insufficient scope',
        output: expect.objectContaining({ statusCode: 403 })
      })
    )
  })

  test('a locked agreement is locked, page or not', () => {
    expect(
      toRequirementDetailOutcome(
        wreckError(409, {
          errorCode: 'AGREEMENT_NOT_EDITABLE',
          page: requirementDetail()
        })
      )
    ).toEqual({ kind: 'locked' })
  })

  test('a refusal carrying the page is refused, with its field errors', () => {
    const page = requirementDetail()

    expect(
      toRequirementDetailOutcome(
        wreckError(412, {
          message: 'Stale',
          errorCode: 'REQUIREMENT_REVISION_CONFLICT',
          fieldErrors: [{ field: 'minimumUnits', message: 'Too many' }],
          page
        })
      )
    ).toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({
        statusCode: 412,
        message: 'Stale',
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        fieldErrors: [{ field: 'minimumUnits', message: 'Too many' }],
        page
      })
    })
  })

  test('a revision conflict is refused even without field errors, for the form to compare', () => {
    const page = requirementDetail()

    expect(
      toRequirementDetailOutcome(
        wreckError(412, { errorCode: 'REQUIREMENT_REVISION_CONFLICT', page })
      )
    ).toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({ fieldErrors: [], page })
    })
  })

  test('a refusal the form cannot answer is unavailable, naming why', () => {
    expect(
      toAddTemplatePageOutcome(
        wreckError(409, {
          errorCode: 'REQUIREMENT_ALREADY_COVERED',
          page: bufferPage()
        })
      )
    ).toEqual({ kind: 'unavailable', reason: 'covered' })
  })

  test.each([
    ['REQUIREMENT_ALREADY_REMOVED', 'gone'],
    ['REQUIREMENT_NOT_REMOVED', 'restored'],
    ['CONCURRENT_MODIFICATION', 'busy'],
    ['REQUIREMENT_NOT_FOUND', 'gone']
  ])(
    'a 409 %s without a page is a change no longer available, %s',
    (errorCode, reason) => {
      expect(
        toRequirementDetailOutcome(wreckError(409, { errorCode }))
      ).toEqual({
        kind: 'unavailable',
        reason
      })
    }
  )

  test('a 409 REQUIREMENT_TEMPLATE_NOT_ADDABLE is no longer available, with the template as GAS names it', () => {
    expect(
      toRequirementDetailOutcome(
        wreckError(409, {
          errorCode: 'REQUIREMENT_TEMPLATE_NOT_ADDABLE',
          template: {
            title: 'Survey',
            reason: 'already-included',
            subjectNoun: null
          }
        })
      )
    ).toEqual({
      kind: 'unavailable',
      reason: 'gone',
      template: {
        title: 'Survey',
        reason: 'already-included',
        subjectNoun: null
      }
    })
  })

  test('any other refusal without a page is thrown on', () => {
    const error = wreckError(422, {
      errorCode: 'INVALID_REQUIREMENT_PARAMETERS'
    })

    expect(() => toRequirementDetailOutcome(error)).toThrow(error)
  })

  test('anything that is not a refusal is thrown on', () => {
    const error = new Error('socket hang up')

    expect(() => toRequirementDetailOutcome(error)).toThrow(error)
  })
})
