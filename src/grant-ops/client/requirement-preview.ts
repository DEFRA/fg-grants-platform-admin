import type { FormValues } from '../view-models/requirement-form-input.view-model.ts'
import { toParameterValues } from '../view-models/requirement-form.view-model.ts'
import type { RequirementTemplateText } from './requirement-text.ts'
import { toRequirementText } from './requirement-text.ts'

const readForm = (form: HTMLFormElement): FormValues => {
  const values: FormValues = {}

  new FormData(form).forEach((value, name) => {
    const previous = values[name]
    const text = String(value)

    values[name] = previous === undefined ? text : [previous, text].flat()
  })

  return values
}

const readTemplate = (preview: HTMLElement): RequirementTemplateText | null => {
  try {
    return JSON.parse(
      preview.dataset.requirementPreview ?? ''
    ) as RequirementTemplateText
  } catch {
    return null
  }
}

const initialisePreview = (preview: HTMLElement) => {
  const form = preview.closest('form')
  const template = readTemplate(preview)

  if (!form || !template) {
    return
  }

  const update = () => {
    preview.textContent = toRequirementText(
      template,
      toParameterValues(readForm(form))
    )
  }

  update()
  form.addEventListener('input', update)
  form.addEventListener('change', update)
}

export const initRequirementPreviews = (root: ParentNode = document): void => {
  root
    .querySelectorAll<HTMLElement>('[data-requirement-preview]')
    .forEach(initialisePreview)
}
