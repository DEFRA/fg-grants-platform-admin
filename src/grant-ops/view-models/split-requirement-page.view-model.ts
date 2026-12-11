import type { ErrorLink } from './requirement-form.view-model.ts'
import {
  toFieldErrorLinks,
  toRequirementFields,
  toRequirementPreview
} from './requirement-form.view-model.ts'
import {
  noteField,
  subjectsField
} from './requirement-form-input.view-model.ts'
import type {
  ChangePageInput,
  ChoiceField,
  ValuesForm
} from './requirement-change-form.view-model.ts'
import {
  errorLinksFor,
  isConflict,
  refusalsOf,
  toCheckLink,
  toFormRevision,
  toNote,
  toSubjectChoice,
  valuesOf,
  wordingOf
} from './requirement-change-form.view-model.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toRequirementHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'

export interface SplitPageView extends RequirementsChrome {
  pageTitle: string
  backHref: string
  caption: string
  heading: string
  errorSummary: ErrorLink[]
  appliesTo: string
  wordingNow: string
  subjects: ChoiceField
  previewHeading: string
  form: ValuesForm
}

export const toSplitPageView = ({
  code,
  clientRef,
  detail,
  submitted
}: ChangePageInput): SplitPageView => {
  const { requirement, templateDefinition } = detail
  const chrome = toRequirementsChrome(code, clientRef, detail)
  const requirementHref = toRequirementHref(
    chrome.requirementsHref,
    requirement.id
  )
  const nouns = requirement.subjectNoun.other
  const values = valuesOf(detail, submitted)
  const refusals = refusalsOf(submitted)
  const fields = toRequirementFields(
    templateDefinition.parameters,
    values,
    refusals,
    ` on those ${nouns}`
  )
  const errorSummary = isConflict(submitted)
    ? [toCheckLink(requirement, 'split', '#wording-now')]
    : [
        ...errorLinksFor(refusals, [subjectsField]),
        ...toFieldErrorLinks(fields),
        ...errorLinksFor(refusals, [noteField])
      ]
  const heading = 'Split this requirement'

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(heading, errorSummary.length > 0),
    backHref: requirementHref,
    caption: requirement.name,
    heading,
    errorSummary,
    appliesTo: requirement.appliesTo,
    wordingNow: wordingOf(requirement),
    subjects: toSubjectChoice(
      requirement.subjectChoices,
      `Which ${nouns} need different values?`,
      submitted
    ),
    previewHeading: `Wording for those ${nouns}`,
    form: {
      revision: toFormRevision(detail, submitted),
      fields,
      wording: wordingOf(requirement),
      preview: toRequirementPreview(templateDefinition),
      note: toNote(detail.reasons.split, submitted),
      submitText: 'Split requirement',
      cancelText: 'Cancel',
      cancelHref: requirementHref
    }
  }
}
