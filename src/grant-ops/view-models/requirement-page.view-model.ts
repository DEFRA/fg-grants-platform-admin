import type {
  RequirementDetail,
  RequirementView
} from '../use-cases/get-requirements.use-case.ts'
import type {
  ErrorLink,
  RequirementField,
  RequirementPreview
} from './requirement-form.view-model.ts'
import {
  toAllFields,
  toFieldErrorLinks,
  toRequirementFields,
  toRequirementPreview
} from './requirement-form.view-model.ts'
import { noteField } from './requirement-form-input.view-model.ts'
import type {
  ReasonBox,
  Submitted,
  ValuesForm
} from './requirement-change-form.view-model.ts'
import {
  errorLinksFor,
  isConflict,
  lastChange,
  refusalsOf,
  toFormRevision,
  toNote,
  valuesOf,
  wordingOf
} from './requirement-change-form.view-model.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toRequirementHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'
import {
  formatTime,
  formatTimeOnDate,
  formatTimestamp,
  plural
} from './requirement-format.view-model.ts'
import type {
  RequirementHistory,
  SummaryRow
} from './requirement-history.view-model.ts'
import {
  statusTexts,
  textRow,
  toHistory
} from './requirement-history.view-model.ts'

export interface MissingValue {
  label: string
  href: string | null
}

export interface RequirementStatusView {
  text: string
  incomplete: boolean
  missing: MissingValue[]
  missingKey: string
}

export interface RequirementPageView extends RequirementsChrome {
  pageTitle: string
  backHref: string
  caption: string
  heading: string
  errorSummary: ErrorLink[]
  appliesTo: string
  status: RequirementStatusView
  removed: string | null
  form: (ValuesForm & { conflict: SummaryRow[] | null }) | null
  wording: string | null
  fixed: boolean
  restore: { action: string; revision: number; note: ReasonBox | null } | null
  addedAgain: { text: string; href: string } | null
  splitHref: string | null
  removeHref: string | null
  history: RequirementHistory | null
}

const toCaption = ({ referenceCode, categoryLabel }: RequirementView) =>
  referenceCode
    ? `${categoryLabel} requirement ${referenceCode}`
    : categoryLabel

const toMissing = (
  requirement: RequirementView,
  fields: RequirementField[],
  linked: boolean
): MissingValue[] => {
  const all = toAllFields(fields)

  return requirement.missingParameterKeys.flatMap((key) => {
    const field = all.find(({ errorKey }) => errorKey === key)

    return field
      ? [{ label: field.label, href: linked ? field.href : null }]
      : []
  })
}

const toStatusView = (
  requirement: RequirementView,
  fields: RequirementField[],
  linked: boolean
): RequirementStatusView => {
  const { status } = requirement
  const missing =
    status === 'incomplete' ? toMissing(requirement, fields, linked) : []

  return {
    text: statusTexts[status],
    incomplete: status === 'incomplete',
    missing,
    missingKey: plural(missing.length, 'Missing value', 'Missing values')
  }
}

const toRemoved = ({ removal }: RequirementView) =>
  removal ? `${formatTimestamp(removal.at)} by ${removal.actorName}` : null

const toConflictRows = (
  requirement: RequirementView,
  merged: string
): SummaryRow[] => {
  const { name, at } = lastChange(requirement)

  return [
    textRow(`Saved by ${name}, ${formatTime(at)}`, wordingOf(requirement)),
    textRow('If you save', merged)
  ]
}

const toConflictLink = (requirement: RequirementView): ErrorLink => {
  const { name, at } = lastChange(requirement)

  return {
    text: `${name} changed this requirement at ${formatTimeOnDate(at)}. Your changes have not been saved`,
    href: '#compare'
  }
}

interface RequirementPageInput {
  code: string
  clientRef: string
  detail: RequirementDetail
  backHref: string
  submitted?: Submitted
}

const toEditForm = (
  { detail, backHref, submitted }: RequirementPageInput,
  fields: RequirementField[],
  preview: RequirementPreview
): RequirementPageView['form'] => {
  const conflict = isConflict(submitted)

  return {
    revision: toFormRevision(detail, submitted),
    fields,
    wording: wordingOf(detail.requirement),
    preview,
    note: toNote(detail.reasons.edit, submitted),
    submitText: conflict ? 'Save my changes' : 'Save changes',
    cancelText: conflict ? 'Keep their changes' : 'Cancel',
    cancelHref: backHref,
    conflict: conflict
      ? toConflictRows(
          detail.requirement,
          wordingOf({ text: submitted?.refusal?.mergedText ?? null })
        )
      : null
  }
}

const toRequirementErrors = (
  { detail, submitted }: RequirementPageInput,
  fields: RequirementField[]
): ErrorLink[] =>
  isConflict(submitted)
    ? [toConflictLink(detail.requirement)]
    : [
        ...toFieldErrorLinks(fields),
        ...errorLinksFor(refusalsOf(submitted), [noteField])
      ]

const toRestore = (
  { detail, submitted }: RequirementPageInput,
  href: string
): RequirementPageView['restore'] =>
  detail.requirement.canRestore
    ? {
        action: `${href}/restore`,
        revision: toFormRevision(detail, submitted),
        note: toNote(detail.reasons.restore, submitted)
      }
    : null

const toAddedAgain = (
  { addedAgain }: RequirementView,
  requirementsHref: string
) =>
  addedAgain
    ? {
        text: `This requirement cannot be restored because it has been added again for ${addedAgain.subjectPlaces}.`,
        href: toRequirementHref(requirementsHref, addedAgain.requirementId)
      }
    : null

export const toRequirementPageView = (
  input: RequirementPageInput
): RequirementPageView => {
  const { code, clientRef, detail, backHref, submitted } = input
  const { requirement, templateDefinition } = detail
  const chrome = toRequirementsChrome(code, clientRef, detail)
  const href = toRequirementHref(chrome.requirementsHref, requirement.id)
  const values = valuesOf(detail, submitted)
  const fields = toRequirementFields(
    templateDefinition.parameters,
    values,
    isConflict(submitted) ? [] : refusalsOf(submitted)
  )
  const form = requirement.canEdit
    ? toEditForm(input, fields, toRequirementPreview(templateDefinition))
    : null
  const errorSummary = form
    ? toRequirementErrors(input, fields)
    : errorLinksFor(refusalsOf(submitted), [noteField])

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(
      requirement.title,
      errorSummary.length > 0
    ),
    backHref,
    caption: toCaption(requirement),
    heading: requirement.title,
    errorSummary,
    appliesTo: requirement.appliesTo,
    status: toStatusView(requirement, fields, form !== null),
    removed: toRemoved(requirement),
    form,
    wording: form ? null : wordingOf(requirement),
    fixed: !requirement.editable,
    restore: toRestore(input, href),
    addedAgain: toAddedAgain(requirement, chrome.requirementsHref),
    splitHref: requirement.canSplit ? `${href}/split` : null,
    removeHref: requirement.canRemove ? `${href}/remove` : null,
    history: toHistory(requirement)
  }
}
