import type { RequirementParameter } from '../use-cases/get-requirements.use-case.ts'
import {
  bufferTemplate,
  deliveryParameters,
  deliveryTemplate
} from '../test-fixtures.ts'
import { everyTypeTemplate } from '../template-fixtures.ts'
import {
  toFieldErrorLinks,
  toFieldName,
  toAddFormValues,
  toStoredFormValues,
  toParameterValues,
  toRequirementFields,
  toRequirementPreview
} from './requirement-form.view-model.ts'

const { parameters: everyType } = everyTypeTemplate()

const storedEveryType = {
  name: 'North field',
  details: 'Hedged on two sides',
  amount: 12.5,
  startDate: '2027-05-15',
  yearly: { day: 1, month: 8 },
  cover: 'CUSTOM',
  minCover: 40,
  animals: ['CATTLE', 'SHEEP']
}

const options = (count: number, nested = false) =>
  Array.from({ length: count }, (_, index) => ({
    value: `O${index}`,
    label: `Option ${index}`,
    ...(nested && index === 0
      ? { parameters: { inner: { type: 'text' as const, label: 'Inner' } } }
      : {})
  }))

const fieldFor = (parameter: RequirementParameter, form = {}) =>
  toRequirementFields({ key: parameter }, form)[0]

describe('requirement form view model', () => {
  test('names a field for its type and place, each part escaped', () => {
    expect(toFieldName('text', ['siteNote'])).toBe('p/text/siteNote')
    expect(toFieldName('number', ['cover', 'A/B C', 'minCover'])).toBe(
      'p/number/cover/A%2FB%20C/minCover'
    )
  })

  test('fills the form from stored values of every type', () => {
    expect(toStoredFormValues(everyType, storedEveryType)).toEqual({
      'p/text/name': 'North field',
      'p/textarea/details': 'Hedged on two sides',
      'p/number/amount': '12.5',
      'p/date/startDate-day': '15',
      'p/date/startDate-month': '5',
      'p/date/startDate-year': '2027',
      'p/dayMonth/yearly-day': '1',
      'p/dayMonth/yearly-month': '8',
      'p/select/cover': 'CUSTOM',
      'p/number/cover/CUSTOM/minCover': '40',
      'p/multiselect/animals': ['CATTLE', 'SHEEP']
    })
  })

  test('starts a new requirement’s fields at their defaults', () => {
    expect(toAddFormValues(bufferTemplate().parameters)).toEqual({
      'p/number/marginWidth': '6',
      'p/multiselect/livestock': ''
    })
  })

  test('leaves a stored value the operator cleared empty, not at its default', () => {
    expect(toStoredFormValues(bufferTemplate().parameters, {})).toEqual({
      'p/number/marginWidth': '',
      'p/multiselect/livestock': ''
    })
  })

  test('starts an option not chosen at its nested defaults, ready to be chosen', () => {
    const parameters: Record<string, RequirementParameter> = {
      cover: {
        type: 'select',
        label: 'Cover',
        options: [
          { value: 'STANDARD', label: 'Standard', text: 'standard cover' },
          {
            value: 'CUSTOM',
            label: 'Custom',
            text: 'at least {{minCover}}% cover',
            parameters: {
              minCover: { type: 'number', label: 'Minimum', defaultValue: 30 }
            }
          }
        ]
      }
    }

    expect(toStoredFormValues(parameters, { cover: 'STANDARD' })).toEqual({
      'p/select/cover': 'STANDARD',
      'p/number/cover/CUSTOM/minCover': '30'
    })
    expect(toStoredFormValues(parameters, { cover: 'CUSTOM' })).toEqual({
      'p/select/cover': 'CUSTOM',
      'p/number/cover/CUSTOM/minCover': ''
    })
  })

  test('leaves empty date parts for a date with no value', () => {
    expect(
      toStoredFormValues(
        { when: { type: 'date', label: 'When' } },
        { when: null }
      )
    ).toEqual({
      'p/date/when-day': '',
      'p/date/when-month': '',
      'p/date/when-year': ''
    })
  })

  test('reads a submitted form back into the values it was filled from', () => {
    expect(
      toParameterValues(toStoredFormValues(everyType, storedEveryType))
    ).toEqual(storedEveryType)
  })

  test('reads empty fields as no value', () => {
    expect(
      toParameterValues({
        'p/text/name': '  ',
        'p/number/amount': '',
        'p/date/startDate-day': '',
        'p/date/startDate-month': '',
        'p/date/startDate-year': '',
        'p/multiselect/animals': undefined
      })
    ).toEqual({ name: null, amount: null, startDate: null, animals: [] })
  })

  test('keeps a value that does not read as its type for GAS to refuse', () => {
    expect(
      toParameterValues({
        'p/number/amount': 'twelve',
        'p/date/startDate-day': '3',
        'p/date/startDate-month': '',
        'p/date/startDate-year': '2027'
      })
    ).toEqual({ amount: 'twelve', startDate: '2027--03' })
  })

  test('keeps a number too long to read as text, not clearing it, for GAS to refuse', () => {
    const huge = `1${'0'.repeat(309)}`

    expect(toParameterValues({ 'p/number/amount': huge })).toEqual({
      amount: huge
    })
  })

  test('reads a single ticked box as a list', () => {
    expect(toParameterValues({ 'p/multiselect/animals': 'SHEEP' })).toEqual({
      animals: ['SHEEP']
    })
  })

  test('sends only the chosen option’s own parameters', () => {
    expect(
      toParameterValues({
        'p/select/cover': 'STANDARD',
        'p/number/cover/CUSTOM/minCover': '40'
      })
    ).toEqual({ cover: 'STANDARD' })
  })

  test('decodes escaped names and ignores fields that are not parameters', () => {
    expect(
      toParameterValues({
        revision: '2',
        note: 'Because',
        'p/select/cover': 'A/B C',
        'p/number/cover/A%2FB%20C/minCover': '7',
        'p/text': 'no key'
      })
    ).toEqual({ cover: 'A/B C', minCover: 7 })
  })

  test('draws text, textarea and character count controls', () => {
    expect(fieldFor({ type: 'text', label: 'Name' }).control).toBe('input')
    expect(fieldFor({ type: 'textarea', label: 'Details' }).control).toBe(
      'textarea'
    )
    expect(
      fieldFor({ type: 'textarea', label: 'Details', maxLength: 200 })
    ).toMatchObject({ control: 'character-count', maxLength: 200 })
  })

  test('draws a number as a narrow input with its unit', () => {
    expect(
      fieldFor({ type: 'number', label: 'Amount', unit: '%' })
    ).toMatchObject({
      control: 'input',
      inputmode: 'numeric',
      widthClass: 'govuk-input--width-5',
      suffix: '%'
    })
    expect(
      fieldFor({ type: 'number', label: 'Area', decimalPlaces: 2 }).inputmode
    ).toBe('decimal')
  })

  test('sizes a number input to the longest value allowed', () => {
    const widthFor = (parameter: object) =>
      fieldFor({ type: 'number', label: 'N', ...parameter }).widthClass

    expect(widthFor({ max: 5 })).toBe('govuk-input--width-2')
    expect(widthFor({ max: 500 })).toBe('govuk-input--width-3')
    expect(widthFor({ max: 99, decimalPlaces: 1 })).toBe('govuk-input--width-4')
    expect(widthFor({ max: '12345' })).toBe('govuk-input--width-5')
    expect(widthFor({ max: 1000000 })).toBe('govuk-input--width-5')
  })

  test('draws a date as parts and links an error to its first part', () => {
    const field = fieldFor(
      { type: 'date', label: 'Start' },
      {
        'p/date/key-day': '15',
        'p/date/key-month': '5',
        'p/date/key-year': '2027'
      }
    )

    expect(field).toMatchObject({
      control: 'date',
      id: 'param-key',
      name: 'p/date/key',
      href: '#param-key-day'
    })
    expect(field.parts).toEqual([
      {
        name: 'day',
        label: 'Day',
        value: '15',
        classes: 'govuk-input--width-2'
      },
      {
        name: 'month',
        label: 'Month',
        value: '5',
        classes: 'govuk-input--width-2'
      },
      {
        name: 'year',
        label: 'Year',
        value: '2027',
        classes: 'govuk-input--width-4'
      }
    ])
    expect(
      fieldFor({ type: 'dayMonth', label: 'Yearly' }).parts?.map(
        ({ name }) => name
      )
    ).toEqual(['day', 'month'])
  })

  test('draws a short select as radios and a long one as a dropdown', () => {
    expect(
      fieldFor({ type: 'select', label: 'Pick', options: options(6) }).control
    ).toBe('radios')
    expect(
      fieldFor({ type: 'select', label: 'Pick', options: options(7) }).control
    ).toBe('select')
    expect(
      fieldFor({ type: 'select', label: 'Pick', options: options(7, true) })
        .control
    ).toBe('radios')
  })

  test('draws a multiselect as checkboxes with the ticked ones checked', () => {
    const field = fieldFor(
      { type: 'multiselect', label: 'Pick', options: options(3) },
      { 'p/multiselect/key': ['O0', 'O2'] }
    )

    expect(field.control).toBe('checkboxes')
    expect(field.options?.map(({ checked }) => checked)).toEqual([
      true,
      false,
      true
    ])
  })

  test('draws an option’s own parameters under it', () => {
    const [, , , , , cover] = toRequirementFields(everyType, {
      'p/select/cover': 'CUSTOM',
      'p/number/cover/CUSTOM/minCover': '40'
    })

    expect(cover?.options?.[1]).toMatchObject({
      value: 'CUSTOM',
      text: 'Custom',
      checked: true,
      fields: [
        {
          control: 'input',
          id: 'param-cover-1-minCover',
          name: 'p/number/cover/CUSTOM/minCover',
          label: 'Minimum cover',
          value: '40'
        }
      ]
    })
  })

  test('puts each refused value’s message on its field, nested ones included', () => {
    const fields = toRequirementFields(
      everyType,
      { 'p/select/cover': 'CUSTOM' },
      [
        { field: 'name', message: 'Enter a name' },
        { field: 'startDate', message: 'Enter a real date' },
        { field: 'cover.minCover', message: 'Enter the minimum cover' }
      ]
    )

    expect(fields[0]?.error).toBe('Enter a name')
    expect(toFieldErrorLinks(fields)).toEqual([
      { text: 'Enter a name', href: '#param-name' },
      { text: 'Enter a real date', href: '#param-startDate-day' },
      { text: 'Enter the minimum cover', href: '#param-cover-1-minCover' }
    ])
  })

  test('links no error under an option that is not chosen', () => {
    const fields = toRequirementFields(
      everyType,
      { 'p/select/cover': 'STANDARD' },
      [{ field: 'cover.minCover', message: 'Enter the minimum cover' }]
    )

    expect(toFieldErrorLinks(fields)).toEqual([])
  })

  test('keeps the parameters in the template’s order with their hints', () => {
    const fields = toRequirementFields(deliveryParameters, {})

    expect(fields.map(({ id }) => id)).toEqual([
      'param-windowStart',
      'param-windowEnd',
      'param-minimumUnits',
      'param-siteNote'
    ])
    expect(fields[1]?.hint).toBe('For example, 31 May')
  })

  test('carries the template for the preview script', () => {
    const template = deliveryTemplate()
    const preview = toRequirementPreview(template)

    expect(JSON.parse(preview.template)).toEqual({
      components: template.components,
      parameters: template.parameters
    })
  })
})
