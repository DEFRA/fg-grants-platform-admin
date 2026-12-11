import type {
  DayMonthValue,
  ParameterValue,
  RequirementParameter
} from '../use-cases/get-requirements.use-case.ts'

const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const placeholderDelimiter = /\{\{|\}\}/

const isText = (
  { minLength = 0, maxLength = Infinity, pattern }: RequirementParameter,
  value: unknown
): boolean => {
  if (typeof value !== 'string') {
    return false
  }

  const text = value.replace(/\r\n?/g, '\n').trim()

  return (
    !placeholderDelimiter.test(text) &&
    text.length >= minLength &&
    text.length <= maxLength &&
    (pattern === undefined || new RegExp(pattern).test(text))
  )
}

const decimalPlacesOf = (value: number): number => {
  const [coefficient = '', exponent] = value.toString().toLowerCase().split('e')
  const decimals = (coefficient.split('.')[1] ?? '').length

  return Math.max(0, decimals - Number(exponent ?? 0))
}

const isNumber = (
  { min = -Infinity, max = Infinity, decimalPlaces }: RequirementParameter,
  value: unknown
): boolean =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= Number(min) &&
  value <= Number(max) &&
  (decimalPlaces === undefined || decimalPlacesOf(value) <= decimalPlaces)

const isCalendarDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false
  }

  const [year = 0, month = 0, day = 0] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

const isDate = ({ min, max }: RequirementParameter, value: unknown): boolean =>
  isCalendarDate(value) &&
  (!min || value >= String(min)) &&
  (!max || value <= String(max))

const isDayMonth = (_parameter: RequirementParameter, value: unknown) => {
  const { day, month } = (value ?? {}) as Partial<DayMonthValue>

  return (
    Number.isInteger(day) &&
    Number.isInteger(month) &&
    Number(month) >= 1 &&
    Number(month) <= 12 &&
    Number(day) >= 1 &&
    Number(day) <= (daysInMonth[Number(month) - 1] ?? 0)
  )
}

const isOption = ({ options = [] }: RequirementParameter, value: unknown) =>
  options.some((option) => option.value === value)

const isSelection = (parameter: RequirementParameter, value: unknown) =>
  Array.isArray(value) &&
  new Set(value).size === value.length &&
  value.every((item) => isOption(parameter, item)) &&
  value.length >= (parameter.minSelected ?? 0) &&
  value.length <= (parameter.maxSelected ?? Infinity)

const checks: Record<
  RequirementParameter['type'],
  (parameter: RequirementParameter, value: unknown) => boolean
> = {
  text: isText,
  textarea: isText,
  number: isNumber,
  date: isDate,
  dayMonth: isDayMonth,
  select: isOption,
  multiselect: isSelection
}

/** GAS's checks before it words a value (`requirement-parameters.js`), so the preview never words a value the save will refuse. */
export const isAcceptedValue = (
  parameter: RequirementParameter,
  value: ParameterValue
): boolean => checks[parameter.type](parameter, value)
