import type { ErrorLink } from './requirement-form.view-model.ts'
import {
  noteField,
  subjectsField
} from './requirement-form-input.view-model.ts'
import type {
  ChangeForm,
  ChangePageInput,
  ChoiceField
} from './requirement-change-form.view-model.ts'
import {
  errorLinksFor,
  isConflict,
  refusalsOf,
  toCheckLink,
  toFormRevision,
  toNote,
  toSubjectChoice,
  wordingOf
} from './requirement-change-form.view-model.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toRequirementHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'

export interface RemovePageView extends RequirementsChrome {
  pageTitle: string
  backHref: string
  caption: string
  heading: string
  errorSummary: ErrorLink[]
  appliesTo: string
  wording: string
  consequence: string
  subjects: ChoiceField | null
  form: ChangeForm
}

export const toRemovePageView = ({
  code,
  clientRef,
  detail,
  submitted
}: ChangePageInput): RemovePageView => {
  const { requirement } = detail
  const chrome = toRequirementsChrome(code, clientRef, detail)
  const requirementHref = toRequirementHref(
    chrome.requirementsHref,
    requirement.id
  )
  const errorSummary = isConflict(submitted)
    ? [toCheckLink(requirement, 'remove', '#wording')]
    : errorLinksFor(refusalsOf(submitted), [subjectsField, noteField])
  const heading = 'Remove this requirement?'
  const nouns = requirement.subjectNoun.other
  const some = requirement.canRemoveSome

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(heading, errorSummary.length > 0),
    backHref: requirementHref,
    caption: requirement.name,
    heading,
    errorSummary,
    appliesTo: requirement.appliesTo,
    wording: wordingOf(requirement),
    consequence: `It will not be in the agreement${some ? ` for those ${nouns}` : ''}. You can restore it until the agreement is offered.`,
    subjects: some
      ? toSubjectChoice(
          requirement.subjectChoices,
          `Which ${nouns} do you want to remove it from?`,
          submitted
        )
      : null,
    form: {
      revision: toFormRevision(detail, submitted),
      note: toNote(detail.reasons.remove, submitted),
      submitText: 'Remove requirement',
      cancelText: 'Cancel',
      cancelHref: requirementHref
    }
  }
}
