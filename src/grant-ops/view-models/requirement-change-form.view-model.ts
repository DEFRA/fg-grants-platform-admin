import type { ReasonField } from '../repositories/requirements.repository.ts'
import type {
  RequirementDetail,
  RequirementView,
  SubjectChoice
} from '../use-cases/get-requirements.use-case.ts'
import type {
  FieldRefusal,
  RequirementRefusal
} from '../use-cases/submit-requirement.use-case.ts'
import { isRevisionConflict } from '../use-cases/gas-refusal.ts'
import type {
  ErrorLink,
  RequirementField,
  RequirementPreview
} from './requirement-form.view-model.ts'
import { toStoredFormValues } from './requirement-form.view-model.ts'
import type { FormValues } from './requirement-form-input.view-model.ts'
import {
  asList,
  asText,
  noteField,
  subjectsField,
  toRevision
} from './requirement-form-input.view-model.ts'
import {
  formatTimeOnDate,
  incompleteWording
} from './requirement-format.view-model.ts'

export interface Submitted {
  form: FormValues
  refusal?: RequirementRefusal<unknown>
}

export interface ChoiceField {
  name: string
  idPrefix: string
  legend: string
  items: Array<{ value: string; text: string; checked: boolean }>
  error?: string
}

export interface ReasonBox extends ReasonField {
  value: string
  error?: string
}

export interface ChangeForm {
  revision: number | null
  note: ReasonBox | null
  submitText: string
  cancelText: string
  cancelHref: string
}

export interface ValuesForm extends ChangeForm {
  fields: RequirementField[]
  wording: string
  preview: RequirementPreview
}

export const errorFor = (fieldErrors: FieldRefusal[], field: string) =>
  fieldErrors.find((error) => error.field === field)?.message

export const refusalsOf = (submitted?: Submitted) =>
  submitted?.refusal?.fieldErrors ?? []

export const errorLinksFor = (
  refusals: FieldRefusal[],
  fields: string[]
): ErrorLink[] =>
  fields.flatMap((field) => {
    const text = errorFor(refusals, field)

    return text ? [{ text, href: `#${field}` }] : []
  })

export const toNote = (
  reason: ReasonField | null,
  submitted?: Submitted
): ReasonBox | null =>
  reason && {
    ...reason,
    value: asText(submitted?.form[noteField]),
    error: errorFor(refusalsOf(submitted), noteField)
  }

export const isConflict = (submitted?: Submitted) =>
  submitted?.refusal !== undefined && isRevisionConflict(submitted.refusal)

/** A conflict moves the revision on so saving again saves over it; otherwise a change saved since is still caught. */
export const toFormRevision = (
  detail: RequirementDetail,
  submitted?: Submitted
) =>
  submitted && !isConflict(submitted)
    ? toRevision(submitted.form.revision)
    : detail.requirement.revision

/** After a conflict the form holds the values saving would save, which GAS merged. */
export const valuesOf = (detail: RequirementDetail, submitted?: Submitted) => {
  const { parameters } = detail.templateDefinition
  const merged = submitted?.refusal?.mergedValues

  return merged
    ? toStoredFormValues(parameters, merged)
    : (submitted?.form ??
        toStoredFormValues(parameters, detail.requirement.parameterValues))
}

export const lastChange = ({ lastChange: change }: RequirementView) => {
  if (!change) {
    throw new Error('A revision conflict on a requirement nobody has changed')
  }

  return { name: change.actorName, at: change.at }
}

export const wordingOf = ({ text }: Pick<RequirementView, 'text'>) =>
  text ?? incompleteWording

export const toCheckLink = (
  requirement: RequirementView,
  change: 'split' | 'remove',
  href: string
): ErrorLink => {
  const { name, at } = lastChange(requirement)

  return {
    text: `${name} changed this requirement at ${formatTimeOnDate(at)}. Check it before you ${change} it.`,
    href
  }
}

export interface ChangePageInput {
  code: string
  clientRef: string
  detail: RequirementDetail
  submitted?: Submitted
}

export const toSubjectChoice = (
  choices: SubjectChoice[],
  legend: string,
  submitted?: Submitted,
  ticked: string[] = asList(submitted?.form[subjectsField])
): ChoiceField => ({
  name: subjectsField,
  idPrefix: subjectsField,
  legend,
  items: choices.map(({ ref, text }) => ({
    value: ref,
    text,
    checked: ticked.includes(ref)
  })),
  error: errorFor(refusalsOf(submitted), subjectsField)
})
