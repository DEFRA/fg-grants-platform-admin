export type FormValues = Record<string, string | string[] | undefined>

export const noteField = 'note'
export const subjectsField = 'subjectRefs'
export const templateField = 'templateCode'
const removalScopeField = 'scope'

export const asList = (value: string | string[] | undefined): string[] =>
  Array.isArray(value) ? value : [value ?? ''].filter(Boolean)

export const asText = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? '') : (value ?? '')

export const toRevision = (value: string | string[] | undefined): number =>
  Number(asText(value))

export const toNoteValue = (
  value: string | string[] | undefined
): string | null => asText(value).trim() || null

export const toSubjectRefs = (value: string | string[] | undefined) =>
  asList(value)

export const toRemovalSubjectRefs = (form: FormValues): string[] | null =>
  asText(form[removalScopeField]) === 'some'
    ? asList(form[subjectsField])
    : null

export const toChosenTemplate = (form: FormValues | null): string =>
  asText(form?.[templateField])
