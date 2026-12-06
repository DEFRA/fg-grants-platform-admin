// @vitest-environment happy-dom
import { bufferTemplate } from '../test-fixtures.ts'
import { initRequirementPreviews } from './requirement-preview.ts'

const { components, parameters } = bufferTemplate()

const escapeAttribute = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

const render = (template = JSON.stringify({ components, parameters })) => {
  document.body.innerHTML = `
    <form>
      <input name="p/number/marginWidth" value="6">
      <input type="checkbox" name="p/multiselect/livestock" value="CATTLE">
      <input type="checkbox" name="p/multiselect/livestock" value="SHEEP">
      <input type="checkbox" name="p/multiselect/livestock" value="PONIES">
      <div data-requirement-preview="${escapeAttribute(template)}">Keep an uncropped margin.</div>
    </form>
  `
}

const preview = () =>
  document.querySelector('[data-requirement-preview]')?.textContent

const tick = (value: string) => {
  const box = document.querySelector(
    `input[value="${value}"]`
  ) as HTMLInputElement

  box.checked = true
  box.dispatchEvent(new Event('change', { bubbles: true }))
}

describe('initRequirementPreviews', () => {
  test('redraws the wording the page loaded from the values the form starts with', () => {
    render()

    initRequirementPreviews()

    expect(preview()).toBe('Not complete yet.')
  })

  test('redraws the wording as a value is typed', () => {
    render()
    initRequirementPreviews()
    tick('SHEEP')
    const width = document.querySelector(
      'input[name="p/number/marginWidth"]'
    ) as HTMLInputElement

    width.value = '12'
    width.dispatchEvent(new Event('input', { bubbles: true }))

    expect(preview()).toBe(
      'Keep an uncropped margin of 12 metres, grazed by sheep.'
    )
  })

  test('says the wording is not complete while a value is missing', () => {
    render()
    initRequirementPreviews()
    const width = document.querySelector(
      'input[name="p/number/marginWidth"]'
    ) as HTMLInputElement

    width.value = '12'
    width.dispatchEvent(new Event('input', { bubbles: true }))

    expect(preview()).toBe('Not complete yet.')
  })

  test('reads boxes ticked under one name as a list', () => {
    render()
    initRequirementPreviews()

    tick('PONIES')
    tick('CATTLE')

    expect(preview()).toBe(
      'Keep an uncropped margin of 6 metres, grazed by cattle and native ponies.'
    )
  })

  test('keeps the wording the page loaded when the template cannot be read', () => {
    render('not json')
    initRequirementPreviews()

    tick('SHEEP')

    expect(preview()).toBe('Keep an uncropped margin.')
  })

  test('leaves a preview outside a form', () => {
    document.body.innerHTML = `<div data-requirement-preview="${escapeAttribute(JSON.stringify({ components, parameters }))}"></div>`

    expect(() => initRequirementPreviews()).not.toThrow()
    expect(preview()).toBe('')
  })
})
