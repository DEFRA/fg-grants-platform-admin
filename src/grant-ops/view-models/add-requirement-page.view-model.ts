import type {
  AddChoicePage,
  AddTemplatePage
} from '../use-cases/get-requirements.use-case.ts'
import type { ErrorLink } from './requirement-form.view-model.ts'
import {
  toAddFormValues,
  toFieldErrorLinks,
  toRequirementFields,
  toRequirementPreview
} from './requirement-form.view-model.ts'
import {
  asList,
  noteField,
  subjectsField,
  templateField
} from './requirement-form-input.view-model.ts'
import type {
  ChoiceField,
  Submitted,
  ValuesForm
} from './requirement-change-form.view-model.ts'
import {
  errorLinksFor,
  refusalsOf,
  toNote,
  toSubjectChoice,
  wordingOf
} from './requirement-change-form.view-model.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toAddHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'

export interface TemplateChoice {
  value: string
  text: string
  hint: { text: string } | null
}

export interface ChooseTemplatePageView extends RequirementsChrome {
  pageTitle: string
  backHref: string
  heading: string
  errorSummary: ErrorLink[]
  templates: TemplateChoice[]
  error: string | null
  cancelHref: string
}

export interface AddPageView extends RequirementsChrome {
  pageTitle: string
  backHref: string
  caption: string
  heading: string
  errorSummary: ErrorLink[]
  subjects: ChoiceField | null
  form: ValuesForm
}

const chooseHeading = 'Which requirement do you want to add?'

const chooseTemplateError = 'Select the requirement you want to add'

export const toChooseTemplatePageView = (
  code: string,
  clientRef: string,
  page: AddChoicePage,
  viewHref: string,
  chosenNothing = false
): ChooseTemplatePageView => ({
  ...toRequirementsChrome(code, clientRef, page),
  pageTitle: toRequirementsPageTitle(chooseHeading, chosenNothing),
  backHref: viewHref,
  heading: chooseHeading,
  errorSummary: chosenNothing
    ? [{ text: chooseTemplateError, href: `#${templateField}` }]
    : [],
  templates: page.templates.map(({ code: value, name, hint }) => ({
    value,
    text: name,
    hint: hint ? { text: hint } : null
  })),
  error: chosenNothing ? chooseTemplateError : null,
  cancelHref: viewHref
})

export interface AddPageInput {
  code: string
  clientRef: string
  page: AddTemplatePage
  viewHref: string
  submitted?: Submitted
}

const toAddSubjects = ({ page, submitted }: AddPageInput): ChoiceField => {
  const choices = page.template.subjectChoices
  const ticked = submitted
    ? asList(submitted.form[subjectsField])
    : choices.slice(0, choices.length === 1 ? 1 : 0).map(({ ref }) => ref)

  return toSubjectChoice(
    choices,
    `Which ${page.template.subjectNoun.other} does it apply to?`,
    submitted,
    ticked
  )
}

export const toAddPageView = (input: AddPageInput): AddPageView => {
  const { code, clientRef, page, viewHref, submitted } = input
  const { template, templateDefinition, offersChoice } = page
  const chrome = toRequirementsChrome(code, clientRef, page)
  const { parameters } = templateDefinition
  const values = submitted?.form ?? toAddFormValues(parameters)
  const refusals = refusalsOf(submitted)
  const fields = toRequirementFields(parameters, values, refusals)
  const errorSummary = [
    ...errorLinksFor(refusals, [subjectsField]),
    ...toFieldErrorLinks(fields),
    ...errorLinksFor(refusals, [noteField])
  ]
  const backHref = offersChoice ? toAddHref(chrome.requirementsHref) : viewHref

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(template.title, errorSummary.length > 0),
    backHref,
    caption: 'Add a requirement',
    heading: template.title,
    errorSummary,
    subjects: template.scopeLevel === 'agreement' ? null : toAddSubjects(input),
    form: {
      revision: null,
      fields,
      wording: wordingOf(template),
      preview: toRequirementPreview(templateDefinition),
      note: toNote(page.reason, submitted),
      submitText: 'Add requirement',
      cancelText: 'Cancel',
      cancelHref: backHref
    }
  }
}
