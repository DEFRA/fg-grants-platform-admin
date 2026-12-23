import { toAdminHref, toGrantCaption } from './allow-list-page.view-model.ts'
import {
  formatUkDateTime,
  formatUkDateTimeInSentence,
  toUtcInstant
} from './window-time.view-model.ts'

export type WindowField = 'name' | 'opensAt' | 'closesAt'

/** What the admin typed, kept exactly as sent. */
export type WindowFormValues = Record<WindowField, string>

export interface WindowFormError {
  field: WindowField | undefined
  text: string
  /** The error summary links here. */
  href: string
}

export interface WindowToSave {
  /** Cleaned the way GAS cleans it. */
  name: string
  /** UTC instants: GAS never receives a local time. */
  opensAt: string
  closesAt: string
}

export const windowNotSavedMessage =
  'The window could not be saved. Check the details and try again.'

const maxNameLength = 100
const whitespaceRuns = /\s+/g

export const cleanWindowName = (name: string): string =>
  name.replace(whitespaceRuns, ' ').trim().normalize('NFC')

const fieldIds: Record<WindowField, string> = {
  name: '#name',
  opensAt: '#opensAt',
  closesAt: '#closesAt'
}

const messages: Record<string, string> = {
  NAME_REQUIRED: 'Enter a window name',
  NAME_TOO_LONG: 'Window name must be 100 characters or less',
  NAME_INVALID_CHARACTERS:
    'Window name must only include letters, numbers, spaces and punctuation',
  OPENS_AT_REQUIRED: 'Enter the opening date and time',
  OPENS_AT_INVALID: 'Opening date and time must be real',
  CLOSES_AT_REQUIRED: 'Enter the closing date and time',
  CLOSES_AT_INVALID: 'Closing date and time must be real',
  CLOSES_AT_NOT_AFTER_OPENS_AT:
    'Closing date and time must be after the opening date and time'
}

const fieldError = (field: WindowField, text: string): WindowFormError => ({
  field,
  text,
  href: fieldIds[field]
})

const nameProblem = (name: string): string | undefined => {
  const cleaned = cleanWindowName(name)

  if (cleaned === '') {
    return messages.NAME_REQUIRED
  }

  return Array.from(cleaned).length > maxNameLength
    ? messages.NAME_TOO_LONG
    : undefined
}

const dateProblem = (
  value: string,
  required: string,
  invalid: string
): string | undefined => {
  if (value === '') {
    return required
  }

  return toUtcInstant(value) ? undefined : invalid
}

/**
 * The checks GrantOps makes itself: what it needs to convert the dates to UTC,
 * and the name's presence and length. Every other rule belongs to GAS.
 */
export const readWindowForm = (
  values: WindowFormValues
):
  | { kind: 'valid'; window: WindowToSave }
  | { kind: 'invalid'; errors: WindowFormError[] } => {
  const problems = [
    ['name', nameProblem(values.name)],
    [
      'opensAt',
      dateProblem(
        values.opensAt,
        messages.OPENS_AT_REQUIRED,
        messages.OPENS_AT_INVALID
      )
    ],
    [
      'closesAt',
      dateProblem(
        values.closesAt,
        messages.CLOSES_AT_REQUIRED,
        messages.CLOSES_AT_INVALID
      )
    ]
  ] as const
  const errors = problems.flatMap(([field, text]) =>
    text ? [fieldError(field, text)] : []
  )
  const opensAt = toUtcInstant(values.opensAt)
  const closesAt = toUtcInstant(values.closesAt)

  return errors.length > 0 || !opensAt || !closesAt
    ? { kind: 'invalid', errors }
    : {
        kind: 'valid',
        window: { name: cleanWindowName(values.name), opensAt, closesAt }
      }
}

interface Overlap {
  name: string
  opensAt: string
  closesAt: string
  overlap: string
}

const isText = (value: unknown): value is string => typeof value === 'string'

const isOverlap = (value: unknown): value is Overlap => {
  const overlap = value as Partial<Record<keyof Overlap, unknown>> | null

  return (
    typeof overlap === 'object' &&
    overlap !== null &&
    isText(overlap.name) &&
    isText(overlap.opensAt) &&
    isText(overlap.closesAt) &&
    isText(overlap.overlap)
  )
}

const toOverlapError = (overlap: Overlap): WindowFormError | undefined => {
  switch (overlap.overlap) {
    case 'OPENS_INSIDE':
      return fieldError(
        'opensAt',
        `Opening date and time must be ${formatUkDateTimeInSentence(overlap.closesAt)} or later, when ${overlap.name} closes`
      )
    case 'CLOSES_INSIDE':
      return fieldError(
        'closesAt',
        `Closing date and time must be ${formatUkDateTimeInSentence(overlap.opensAt)} or earlier, when ${overlap.name} opens`
      )
    case 'COVERS':
      return {
        field: undefined,
        text: `This window overlaps ${overlap.name} (opens ${formatUkDateTime(overlap.opensAt)}, closes ${formatUkDateTime(overlap.closesAt)})`,
        href: fieldIds.opensAt
      }
    default:
      return undefined
  }
}

const toCodeErrors = (field: WindowField, codes: unknown): WindowFormError[] =>
  Array.isArray(codes)
    ? codes.flatMap((code) =>
        isText(code) && messages[code]
          ? [fieldError(field, messages[code])]
          : []
      )
    : []

/**
 * GAS's `GRANT_WINDOW_VALIDATION_FAILED` details as messages for the page.
 * Empty when GAS named nothing this page knows how to say.
 */
export const toGasWindowErrors = (body: unknown): WindowFormError[] => {
  const details =
    (body as { details?: Record<string, unknown> } | null)?.details ?? {}
  const overlaps = Array.isArray(details.overlaps)
    ? details.overlaps.filter(isOverlap)
    : []

  return [
    ...toCodeErrors('name', details.name),
    ...toCodeErrors('opensAt', details.opensAt),
    ...toCodeErrors('closesAt', details.closesAt),
    ...overlaps.flatMap((overlap) => toOverlapError(overlap) ?? [])
  ]
}

export const toWindowAddedNotice = (name: string): string =>
  `${name} window added`

/** The first message on each field, and every message in the summary. */
export const toFormFeedback = (
  errors: WindowFormError[],
  notSaved?: string
): {
  errors: Partial<Record<WindowField, string>>
  errorSummary: { text: string; href?: string }[]
} => {
  const fieldErrors: Partial<Record<WindowField, string>> = {}

  for (const { field, text } of errors) {
    if (field && !fieldErrors[field]) {
      fieldErrors[field] = text
    }
  }

  return {
    errors: fieldErrors,
    errorSummary: notSaved
      ? [{ text: notSaved }]
      : errors.map(({ text, href }) => ({ text, href }))
  }
}

export interface AddWindowPage {
  pageTitle: string
  grantCaption: string
  backHref: string
  formAction: string
  revision: unknown
  values: WindowFormValues
  errors: Partial<Record<WindowField, string>>
  errorSummary: { text: string; href?: string }[]
}

export const toAddWindowHref = (code: string): string =>
  `${toAdminHref(code)}/windows/new`

export const toAddWindowPage = (
  code: string,
  {
    revision,
    values,
    errors = [],
    notSaved
  }: {
    revision: unknown
    values: WindowFormValues
    errors?: WindowFormError[]
    /** A refusal the page explains as a whole, not against a field. */
    notSaved?: string
  }
): AddWindowPage => {
  const feedback = toFormFeedback(errors, notSaved)

  return {
    pageTitle: `${feedback.errorSummary.length > 0 ? 'Error: ' : ''}Add a window`,
    grantCaption: toGrantCaption(code),
    backHref: toAdminHref(code),
    formAction: toAddWindowHref(code),
    revision,
    values,
    ...feedback
  }
}
