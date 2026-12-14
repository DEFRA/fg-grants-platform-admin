import type {
  DayMonthValue,
  ParameterType,
  ParameterValue,
  ParameterValues,
  RequirementParameter,
  RequirementTemplateDefinition
} from '../use-cases/get-requirements.use-case.ts'
import type { FieldRefusal } from '../use-cases/submit-requirement.use-case.ts'
import type { FormValues } from './requirement-form-input.view-model.ts'
import { asList, asText } from './requirement-form-input.view-model.ts'

/** Field names (`p/<type>/<key>`, nested `p/<type>/<select>/<option>/<key>`) carry each value's type and place, so a save needs nothing fetched first. */
const fieldPrefix = 'p'

type DatePart = 'day' | 'month' | 'year'

export interface DatePartField {
  name: DatePart
  label: string
  value: string
  classes: string
}

export interface OptionField {
  value: string
  text: string
  checked: boolean
  fields: RequirementField[]
}

export type FieldControl =
  | 'input'
  | 'textarea'
  | 'character-count'
  | 'date'
  | 'radios'
  | 'select'
  | 'checkboxes'

export interface RequirementField {
  control: FieldControl
  id: string
  name: string
  errorKey: string
  label: string
  hint?: string
  error?: string
  href: string
  value?: string
  inputmode?: 'decimal' | 'numeric'
  suffix?: string
  widthClass?: string
  maxLength?: number
  parts?: DatePartField[]
  options?: OptionField[]
}

export interface ErrorLink {
  text: string
  href: string
}

interface ParameterPlace {
  path: string[]
  errorKey: string
  id: string
}

export const toFieldName = (type: ParameterType, path: string[]): string =>
  [fieldPrefix, type, ...path.map(encodeURIComponent)].join('/')

const datePartNames: Record<ParameterType, DatePart[]> = {
  date: ['day', 'month', 'year'],
  dayMonth: ['day', 'month'],
  text: [],
  textarea: [],
  number: [],
  select: [],
  multiselect: []
}

const datePartLabels: Record<DatePart, string> = {
  day: 'Day',
  month: 'Month',
  year: 'Year'
}

const datePartClasses: Record<DatePart, string> = {
  day: 'govuk-input--width-2',
  month: 'govuk-input--width-2',
  year: 'govuk-input--width-4'
}

const datePartPattern = /-(day|month|year)$/

/** Options past this many, none with parameters of their own, are a dropdown rather than radios. */
const radioLimit = 6

const toDateParts = (
  type: 'date' | 'dayMonth',
  value: ParameterValue | undefined
): Partial<Record<DatePart, string>> => {
  if (type === 'date' && typeof value === 'string') {
    const [year = '', month = '', day = ''] = value.split('-')

    return { day: String(Number(day)), month: String(Number(month)), year }
  }

  const dayMonth = value as DayMonthValue | null | undefined

  return dayMonth
    ? { day: String(dayMonth.day), month: String(dayMonth.month) }
    : {}
}

const storedToForm = (
  name: string,
  parameter: RequirementParameter,
  value: ParameterValue | undefined
): FormValues => {
  if (parameter.type === 'date' || parameter.type === 'dayMonth') {
    const parts = toDateParts(parameter.type, value)

    return Object.fromEntries(
      datePartNames[parameter.type].map((part) => [
        `${name}-${part}`,
        parts[part] ?? ''
      ])
    )
  }

  if (Array.isArray(value)) {
    return { [name]: value }
  }

  return { [name]: value === null || value === undefined ? '' : String(value) }
}

const nestedPlace = (
  key: string,
  option: string,
  optionIndex: number,
  nestedKey: string
): ParameterPlace => ({
  path: [key, option, nestedKey],
  errorKey: `${key}.${nestedKey}`,
  id: `param-${key}-${optionIndex}-${nestedKey}`
})

const topPlace = (key: string): ParameterPlace => ({
  path: [key],
  errorKey: key,
  id: `param-${key}`
})

type ReadValue = (
  key: string,
  parameter: RequirementParameter
) => ParameterValue | undefined

const defaultOf: ReadValue = (_key, parameter) => parameter.defaultValue

const toFormValuesBy = (
  parameters: Record<string, RequirementParameter>,
  read: ReadValue
): FormValues =>
  Object.entries(parameters).reduce<FormValues>((form, [key, parameter]) => {
    const value = read(key, parameter)
    const nested = (parameter.options ?? []).flatMap((option) =>
      Object.entries(option.parameters ?? {}).map(([nestedKey, inner]) =>
        storedToForm(
          toFieldName(
            inner.type,
            nestedPlace(key, option.value, 0, nestedKey).path
          ),
          inner,
          value === option.value ? read(nestedKey, inner) : inner.defaultValue
        )
      )
    )

    return Object.assign(
      form,
      storedToForm(toFieldName(parameter.type, [key]), parameter, value),
      ...nested
    )
  }, {})

export const toAddFormValues = (
  parameters: Record<string, RequirementParameter>
): FormValues => toFormValuesBy(parameters, defaultOf)

/** A recorded requirement's form: its stored values, so one the operator cleared stays cleared. */
export const toStoredFormValues = (
  parameters: Record<string, RequirementParameter>,
  values: ParameterValues
): FormValues => toFormValuesBy(parameters, (key) => values[key])

const numberPattern = /^-?\d+(\.\d+)?$/

/** A number too long for JavaScript stays text, so GAS refuses it as it refuses any other bad number. */
const toNumber = (value: string): number | string => {
  const number = Number(value)

  return numberPattern.test(value) && Number.isFinite(number) ? number : value
}

const pad = (value: string): string => value && value.padStart(2, '0')

interface ReadField {
  type: ParameterType
  path: string[]
  value: ParameterValue
}

const readDate = (
  type: 'date' | 'dayMonth',
  parts: Partial<Record<DatePart, string>>
): ParameterValue => {
  const { day = '', month = '', year = '' } = parts

  if (!`${day}${month}${year}`) {
    return null
  }

  return type === 'date'
    ? `${year}-${pad(month)}-${pad(day)}`
    : { day: toNumber(day), month: toNumber(month) }
}

const readScalar = (
  type: ParameterType,
  raw: string | string[] | undefined
): ParameterValue => {
  if (type === 'multiselect') {
    return asList(raw)
  }

  const text = asText(raw).trim()

  if (!text) {
    return null
  }

  return type === 'number' ? toNumber(text) : asText(raw)
}

const parseName = (
  name: string
): { type: ParameterType; path: string[]; part?: DatePart } | null => {
  const [prefix, type, ...path] = name.split('/')

  if (prefix !== fieldPrefix || !type || path.length === 0) {
    return null
  }

  const last = path.at(-1) ?? ''
  const part = datePartPattern.exec(last)?.[1] as DatePart | undefined
  const decoded = path.map((segment, index) =>
    decodeURIComponent(
      index === path.length - 1 ? segment.replace(datePartPattern, '') : segment
    )
  )

  return { type: type as ParameterType, path: decoded, part }
}

const readFields = (form: FormValues): ReadField[] => {
  const dates = new Map<
    string,
    {
      type: 'date' | 'dayMonth'
      path: string[]
      parts: Partial<Record<DatePart, string>>
    }
  >()
  const fields: ReadField[] = []

  for (const [name, raw] of Object.entries(form)) {
    const parsed = parseName(name)

    if (!parsed) {
      continue
    }

    const { type, path, part } = parsed

    if (part && (type === 'date' || type === 'dayMonth')) {
      const key = path.join('/')
      const date = dates.get(key) ?? { type, path, parts: {} }
      date.parts[part] = asText(raw).trim()
      dates.set(key, date)
    } else {
      fields.push({ type, path, value: readScalar(type, raw) })
    }
  }

  return [
    ...fields,
    ...[...dates.values()].map(({ type, path, parts }) => ({
      type,
      path,
      value: readDate(type, parts)
    }))
  ]
}

const selectedOf = (fields: ReadField[], key: string): ParameterValue =>
  fields.find(({ path }) => path.length === 1 && path[0] === key)?.value ?? null

/** A value that doesn't read as its type goes as typed, for GAS to refuse with a message the form then shows. */
export const toParameterValues = (form: FormValues): ParameterValues => {
  const fields = readFields(form)

  return Object.fromEntries(
    fields
      .filter(
        ({ path }) =>
          path.length === 1 || selectedOf(fields, path[0] ?? '') === path[1]
      )
      .map(({ path, value }) => [path.at(-1) ?? '', value])
  )
}

const toOptionFields = (
  key: string,
  parameter: RequirementParameter,
  form: FormValues,
  errors: Map<string, string>,
  name: string
): OptionField[] => {
  const chosen =
    parameter.type === 'multiselect' ? asList(form[name]) : [asText(form[name])]

  return (parameter.options ?? []).map((option, index) => ({
    value: option.value,
    text: option.label,
    checked: chosen.includes(option.value),
    fields: Object.entries(option.parameters ?? {}).map(([nestedKey, inner]) =>
      toField(
        nestedPlace(key, option.value, index, nestedKey),
        inner,
        form,
        errors
      )
    )
  }))
}

const choiceControl = (parameter: RequirementParameter): FieldControl => {
  if (parameter.type === 'multiselect') {
    return 'checkboxes'
  }

  const options = parameter.options ?? []
  const nests = options.some(
    ({ parameters = {} }) => Object.keys(parameters).length
  )

  return options.length > radioLimit && !nests ? 'select' : 'radios'
}

const textControl = (parameter: RequirementParameter): FieldControl => {
  if (parameter.type !== 'textarea') {
    return 'input'
  }

  return parameter.maxLength ? 'character-count' : 'textarea'
}

const controlOf = (parameter: RequirementParameter): FieldControl => {
  if (parameter.type === 'date' || parameter.type === 'dayMonth') {
    return 'date'
  }

  return parameter.type === 'select' || parameter.type === 'multiselect'
    ? choiceControl(parameter)
    : textControl(parameter)
}

const numberWidths = [2, 3, 4, 5]

const toNumberWidth = ({ max, decimalPlaces }: RequirementParameter) => {
  const digits =
    max === undefined
      ? Infinity
      : String(Math.trunc(Number(max))).length +
        (decimalPlaces ? decimalPlaces + 1 : 0)

  return `govuk-input--width-${numberWidths.find((width) => width >= digits) ?? 5}`
}

const numberInput = (parameter: RequirementParameter) =>
  parameter.type === 'number'
    ? {
        inputmode: parameter.decimalPlaces
          ? ('decimal' as const)
          : ('numeric' as const),
        widthClass: toNumberWidth(parameter)
      }
    : {}

const toParts = (
  parameter: RequirementParameter,
  name: string,
  form: FormValues
): DatePartField[] =>
  datePartNames[parameter.type].map((part) => ({
    name: part,
    label: datePartLabels[part],
    value: asText(form[`${name}-${part}`]),
    classes: datePartClasses[part]
  }))

const hrefOf = (control: FieldControl, id: string): string =>
  control === 'date' ? `#${id}-day` : `#${id}`

const toField = (
  place: ParameterPlace,
  parameter: RequirementParameter,
  form: FormValues,
  errors: Map<string, string>
): RequirementField => {
  const name = toFieldName(parameter.type, place.path)
  const control = controlOf(parameter)

  return {
    control,
    id: place.id,
    name,
    errorKey: place.errorKey,
    label: parameter.label,
    hint: parameter.hint,
    error: errors.get(place.errorKey),
    href: hrefOf(control, place.id),
    value: asText(form[name]),
    suffix: parameter.unit,
    maxLength: parameter.maxLength,
    ...numberInput(parameter),
    ...(control === 'date' ? { parts: toParts(parameter, name, form) } : {}),
    ...(parameter.options
      ? {
          options: toOptionFields(
            place.path[0] ?? '',
            parameter,
            form,
            errors,
            name
          )
        }
      : {})
  }
}

const toErrorMap = (fieldErrors: FieldRefusal[]): Map<string, string> =>
  new Map(fieldErrors.map(({ field, message }) => [field, message]))

export const toRequirementFields = (
  parameters: Record<string, RequirementParameter>,
  form: FormValues,
  fieldErrors: FieldRefusal[] = [],
  labelSuffix = ''
): RequirementField[] => {
  const errors = toErrorMap(fieldErrors)

  return Object.entries(parameters).map(([key, parameter]) => {
    const field = toField(topPlace(key), parameter, form, errors)

    return { ...field, label: `${field.label}${labelSuffix}` }
  })
}

export const toAllFields = (fields: RequirementField[]): RequirementField[] =>
  fields.flatMap((field) => [
    field,
    ...toAllFields(
      (field.options ?? [])
        .filter(({ checked }) => checked)
        .flatMap((option) => option.fields)
    )
  ])

export const toFieldErrorLinks = (fields: RequirementField[]): ErrorLink[] =>
  toAllFields(fields).flatMap(({ error, href }) =>
    error ? [{ text: error, href }] : []
  )

export interface RequirementPreview {
  template: string
}

export const toRequirementPreview = (
  template: RequirementTemplateDefinition
): RequirementPreview => ({
  template: JSON.stringify({
    components: template.components,
    parameters: template.parameters
  })
})
