import {
  formatUkDateTime,
  formatUkDateTimeInSentence,
  toLocalInputValue,
  toUtcInstant
} from './window-time.view-model.ts'

describe('toUtcInstant', () => {
  test.each([
    ['2027-07-01T09:00', '2027-07-01T08:00:00Z'],
    ['2027-01-15T09:00', '2027-01-15T09:00:00Z'],
    ['2028-02-29T00:00', '2028-02-29T00:00:00Z'],
    ['2027-09-01T23:45', '2027-09-01T22:45:00Z'],
    ['2027-03-28T01:30', '2027-03-28T01:30:00Z'],
    ['2027-10-31T00:30', '2027-10-30T23:30:00Z'],
    ['2027-10-31T01:30', '2027-10-31T00:30:00Z'],
    ['2027-10-31T02:00', '2027-10-31T02:00:00Z'],
    ['2027-09-01T09:10', '2027-09-01T08:10:00Z']
  ])('reads %s as UK time: %s', (value, expected) => {
    expect(toUtcInstant(value)).toBe(expected)
  })

  test.each([
    '',
    '2027-02-29T09:00',
    '2027-09-01T24:00',
    '01/09/27',
    '2027-09-01T09:00:30',
    '2027-09-01',
    '2027-13-01T09:00',
    '2027-09-01T09:60',
    '0100-01-01T09:00',
    '0999-06-01T09:00',
    '1000-06-01T09:00',
    '1969-12-31T23:59'
  ])('refuses %j', (value) => {
    expect(toUtcInstant(value)).toBeUndefined()
  })
})

describe('formatting UTC instants as UK time', () => {
  test.each([
    ['2027-07-01T08:00:00Z', '1 July 2027, 9am'],
    ['2027-05-01T11:00:00Z', '1 May 2027, midday'],
    ['2027-04-30T23:00:00Z', '1 May 2027, 12am'],
    ['2027-02-01T09:15:00Z', '1 February 2027, 9:15am'],
    ['2027-02-01T21:45:00Z', '1 February 2027, 9:45pm']
  ])('%s is %s', (instant, expected) => {
    expect(formatUkDateTime(instant)).toBe(expected)
  })

  test('reads a sentence form', () => {
    expect(formatUkDateTimeInSentence('2027-04-30T23:00:00Z')).toBe(
      '1 May 2027 at 12am'
    )
  })

  test('hands back what it cannot read', () => {
    expect(formatUkDateTime('soon')).toBe('soon')
    expect(toLocalInputValue('soon')).toBe('')
  })

  test.each([
    ['2027-07-01T08:00:00Z', '2027-07-01T09:00'],
    ['2027-01-15T09:00:00Z', '2027-01-15T09:00'],
    ['2027-04-30T23:00:00Z', '2027-05-01T00:00'],
    ['2027-10-30T23:30:00.000Z', '2027-10-31T00:30']
  ])('shows %s in a datetime-local input as %s', (instant, expected) => {
    expect(toLocalInputValue(instant)).toBe(expected)
  })
})
