import { render } from '#test/utils.ts'
import type { RequirementField } from '../../../../grant-ops/view-models/requirement-form.view-model.ts'
import { toRequirementFields } from '../../../../grant-ops/view-models/requirement-form.view-model.ts'
import { everyTypeTemplate } from '../../../../grant-ops/template-fixtures.ts'

const { parameters } = everyTypeTemplate()

const renderFields = (fields: RequirementField[]) =>
  render('requirement-fields', { fields })

const fieldsWith = (
  form: Record<string, string | string[]> = {},
  fieldErrors: { field: string; message: string }[] = []
) => renderFields(toRequirementFields(parameters, form, fieldErrors))

describe('requirement fields component', () => {
  test('labels a text input with its name and value', () => {
    const $ = fieldsWith({ 'p/text/name': 'North field' })
    const $input = $('#param-name')

    expect($input.attr('name')).toBe('p/text/name')
    expect($input.val()).toBe('North field')
    expect($('label[for="param-name"]').text().trim()).toBe('Name')
  })

  test('escapes what the operator typed', () => {
    const $ = fieldsWith({ 'p/textarea/details': '<script>alert(1)</script>' })

    expect($('script')).toHaveLength(0)
    expect($('#param-details').text()).toBe('<script>alert(1)</script>')
  })

  test('counts characters on a textarea with a limit', () => {
    const $ = fieldsWith()

    expect(
      $('[data-module="govuk-character-count"]').attr('data-maxlength')
    ).toBe('200')
    expect($('textarea#param-details').attr('name')).toBe('p/textarea/details')
  })

  test('draws a number with its unit as a numeric input', () => {
    const $ = fieldsWith({ 'p/number/amount': '12' })

    expect($('#param-amount').attr('inputmode')).toBe('numeric')
    expect($('#param-amount').attr('class')).toContain('govuk-input--width-5')
    expect(
      $('#param-amount')
        .closest('.govuk-input__wrapper')
        .find('.govuk-input__suffix')
        .text()
        .trim()
    ).toBe('%')
  })

  test('sizes fieldset legends small, or as the page asks', () => {
    const fields = toRequirementFields(parameters, {})

    expect(
      render('requirement-fields', { fields })('legend').first().attr('class')
    ).toContain('govuk-fieldset__legend--s')
    expect(
      render('requirement-fields', {
        fields,
        legendClasses: 'govuk-fieldset__legend--m'
      })('legend')
        .first()
        .attr('class')
    ).toContain('govuk-fieldset__legend--m')
  })

  test('draws a date as day, month and year parts in a fieldset', () => {
    const $ = fieldsWith({
      'p/date/startDate-day': '15',
      'p/date/startDate-month': '5',
      'p/date/startDate-year': '2027'
    })
    const $fieldset = $('#param-startDate').closest('fieldset')

    expect($fieldset.find('legend').text().trim()).toBe('Start date')
    expect(
      $fieldset
        .find('input')
        .map((_, input) => [
          [$(input).attr('id'), $(input).attr('name'), $(input).val()]
        ])
        .get()
    ).toEqual([
      ['param-startDate-day', 'p/date/startDate-day', '15'],
      ['param-startDate-month', 'p/date/startDate-month', '5'],
      ['param-startDate-year', 'p/date/startDate-year', '2027']
    ])
    expect($('#param-yearly').find('input')).toHaveLength(2)
  })

  test('marks every part of a refused date', () => {
    const $ = fieldsWith({}, [
      { field: 'startDate', message: 'Enter a real date' }
    ])

    expect($('#param-startDate-error').text()).toContain('Enter a real date')
    expect($('#param-startDate .govuk-input--error')).toHaveLength(3)
  })

  test('reveals an option’s own parameters under it', () => {
    const $ = fieldsWith({ 'p/select/cover': 'CUSTOM' })
    const $custom = $('input[name="p/select/cover"][value="CUSTOM"]')

    expect(
      $('#param-cover').closest('fieldset').find('legend').text().trim()
    ).toBe('Cover')
    expect($custom.attr('checked')).toBeDefined()
    expect(
      $(`#${$custom.attr('data-aria-controls')}`)
        .find('#param-cover-1-minCover')
        .attr('name')
    ).toBe('p/number/cover/CUSTOM/minCover')
  })

  test('draws a multiselect as checkboxes with the ticked ones checked', () => {
    const $ = fieldsWith({ 'p/multiselect/animals': ['SHEEP'] })
    const $boxes = $('input[type="checkbox"][name="p/multiselect/animals"]')

    expect($boxes.map((_, box) => $(box).val()).get()).toEqual([
      'CATTLE',
      'SHEEP'
    ])
    expect(
      $boxes.map((_, box) => $(box).attr('checked') !== undefined).get()
    ).toEqual([false, true])
  })

  test('draws a long select as a dropdown with a blank first option', () => {
    const $ = renderFields(
      toRequirementFields(
        {
          crop: {
            type: 'select',
            label: 'Crop',
            options: Array.from({ length: 7 }, (_, index) => ({
              value: `C${index}`,
              label: `Crop ${index}`
            }))
          }
        },
        { 'p/select/crop': 'C3' }
      )
    )

    expect($('select#param-crop option').first().text().trim()).toBe(
      'Choose an option'
    )
    expect($('select#param-crop option:selected').val()).toBe('C3')
    expect($('label[for="param-crop"]').text().trim()).toBe('Crop')
  })

  test('ties a hint and an error to their field', () => {
    const $ = renderFields(
      toRequirementFields(
        { name: { type: 'text', label: 'Name', hint: 'As on the map' } },
        {},
        [{ field: 'name', message: 'Enter a name' }]
      )
    )
    const describedBy = $('#param-name').attr('aria-describedby')

    expect(describedBy).toBe('param-name-hint param-name-error')
    expect($('#param-name-hint').text().trim()).toBe('As on the map')
    expect($('#param-name-error').text()).toContain('Enter a name')
  })
})
