import type { RequirementParameter } from '../use-cases/get-requirements.use-case.ts'
import { bufferTemplate } from '../test-fixtures.ts'
import { isAcceptedValue } from './requirement-value.ts'

const text = (constraints: Partial<RequirementParameter> = {}) =>
  ({ type: 'text', label: 'Text', ...constraints }) as RequirementParameter

const number = (constraints: Partial<RequirementParameter> = {}) =>
  ({ type: 'number', label: 'Number', ...constraints }) as RequirementParameter

const options = [
  { value: 'CATTLE', label: 'Cattle', text: 'cattle' },
  { value: 'SHEEP', label: 'Sheep', text: 'sheep' },
  { value: 'PONIES', label: 'Ponies', text: 'ponies' }
]

describe('requirement value view model', () => {
  test('takes text within its length and pattern, trimmed as GAS trims it', () => {
    const parameter = text({ minLength: 3, maxLength: 5, pattern: '^[a-z]+$' })

    expect(isAcceptedValue(parameter, '  abc \r\n')).toBe(true)
    expect(isAcceptedValue(parameter, 'ab')).toBe(false)
    expect(isAcceptedValue(parameter, 'abcdef')).toBe(false)
    expect(isAcceptedValue(parameter, 'ABC')).toBe(false)
    expect(isAcceptedValue(text(), 42)).toBe(false)
  })

  test('refuses text holding a placeholder', () => {
    expect(isAcceptedValue(text(), 'see {{other}}')).toBe(false)
    expect(isAcceptedValue(text(), 'ends }}')).toBe(false)
  })

  test('takes a number within its range and decimal places', () => {
    const margin = bufferTemplate().parameters
      .marginWidth as RequirementParameter

    expect(isAcceptedValue(margin, 6)).toBe(true)
    expect(isAcceptedValue(margin, 30)).toBe(false)
    expect(isAcceptedValue(margin, 1)).toBe(false)
    expect(isAcceptedValue(number({ decimalPlaces: 1 }), 2.5)).toBe(true)
    expect(isAcceptedValue(number({ decimalPlaces: 1 }), 2.55)).toBe(false)
    expect(isAcceptedValue(number({ decimalPlaces: 0 }), 1e-7)).toBe(false)
    expect(isAcceptedValue(number(), 'twelve')).toBe(false)
    expect(isAcceptedValue(number(), Infinity)).toBe(false)
  })

  test('takes a real date within its range', () => {
    const date = {
      type: 'date',
      label: 'Date',
      min: '2027-01-01',
      max: '2027-12-31'
    } as RequirementParameter

    expect(isAcceptedValue(date, '2027-05-15')).toBe(true)
    expect(isAcceptedValue(date, '2027-02-30')).toBe(false)
    expect(isAcceptedValue(date, '2026-12-31')).toBe(false)
    expect(isAcceptedValue(date, '2028-01-01')).toBe(false)
    expect(isAcceptedValue(date, '2027--03')).toBe(false)
    expect(isAcceptedValue({ type: 'date', label: 'Any' }, '2030-01-01')).toBe(
      true
    )
  })

  test('takes a real day and month, 29 February included', () => {
    const dayMonth = {
      type: 'dayMonth',
      label: 'Yearly'
    } as RequirementParameter

    expect(isAcceptedValue(dayMonth, { day: 29, month: 2 })).toBe(true)
    expect(isAcceptedValue(dayMonth, { day: 30, month: 2 })).toBe(false)
    expect(isAcceptedValue(dayMonth, { day: 1, month: 13 })).toBe(false)
    expect(isAcceptedValue(dayMonth, { day: '1', month: 8 })).toBe(false)
    expect(isAcceptedValue(dayMonth, null)).toBe(false)
  })

  test('takes a select value only when it is one of the options', () => {
    const select = {
      type: 'select',
      label: 'Cover',
      options
    } as RequirementParameter

    expect(isAcceptedValue(select, 'SHEEP')).toBe(true)
    expect(isAcceptedValue(select, 'GOATS')).toBe(false)
    expect(isAcceptedValue({ type: 'select', label: 'None' }, 'X')).toBe(false)
  })

  test('takes a selection of distinct options within its counts', () => {
    const multiselect = {
      type: 'multiselect',
      label: 'Livestock',
      minSelected: 2,
      maxSelected: 2,
      options
    } as RequirementParameter

    expect(isAcceptedValue(multiselect, ['CATTLE', 'SHEEP'])).toBe(true)
    expect(isAcceptedValue(multiselect, ['CATTLE'])).toBe(false)
    expect(isAcceptedValue(multiselect, ['CATTLE', 'SHEEP', 'PONIES'])).toBe(
      false
    )
    expect(isAcceptedValue(multiselect, ['CATTLE', 'CATTLE'])).toBe(false)
    expect(isAcceptedValue(multiselect, ['CATTLE', 'GOATS'])).toBe(false)
    expect(isAcceptedValue(multiselect, 'CATTLE')).toBe(false)
  })
})
