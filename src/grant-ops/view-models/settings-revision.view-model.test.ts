import { toGasRevision } from './settings-revision.view-model.ts'

describe('toGasRevision', () => {
  test.each([
    ['0', 0],
    ['5', 5],
    ['007', 7]
  ])('turns the whole number %j into %i', (field, expected) => {
    expect(toGasRevision(field)).toBe(expected)
  })

  test.each([undefined, '', 'abc', '1.5', '-1', ' 5', '9007199254740993'])(
    'leaves %j as it came for GAS to refuse',
    (field) => {
      expect(toGasRevision(field)).toBe(field)
    }
  )
})
