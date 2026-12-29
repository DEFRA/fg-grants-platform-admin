import { describeSettingsFailure, toSaveFailure } from './save-failure.ts'

const refusal = (statusCode: number, errorCode?: string) => ({
  statusCode,
  message: 'refused',
  errorCode,
  body: {}
})

describe('toSaveFailure', () => {
  test.each([
    [refusal(409, 'GRANT_SETTINGS_CHANGED'), 'changed'],
    [refusal(409, 'OTHER'), 'other'],
    [refusal(403, 'GRANT_ADMIN_ACCESS_DENIED'), 'forbidden'],
    [refusal(404), 'not-found'],
    [refusal(400), 'invalid-request'],
    [refusal(400, 'SOMETHING'), 'other']
  ] as const)('classifies %j as %s', (input, expected) => {
    expect(toSaveFailure(input)).toBe(expected)
  })
})

describe('describeSettingsFailure', () => {
  test('gives the reference and the error name and message only', () => {
    const error = Object.assign(new Error('GAS down'), {
      data: { payload: { sbi: '900000002' } }
    })

    const message = describeSettingsFailure('save', 'woodland', 'req-1', error)

    expect(message).toContain('save failed')
    expect(message).toContain('reference req-1')
    expect(message).toContain('woodland')
    expect(message).toContain('GAS down')
    expect(message).not.toContain('900000002')
  })

  test('says it was a read when nothing was being saved', () => {
    expect(
      describeSettingsFailure(
        'read',
        'woodland',
        'req-1',
        new Error('GAS down')
      )
    ).toContain('read failed')
  })
})
