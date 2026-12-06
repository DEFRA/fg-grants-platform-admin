import { render } from '#test/utils.ts'

const form = {
  note: { label: 'Reason for change (optional)', hint: null, value: 'Why' },
  submitText: 'Save changes',
  cancelHref: '/requirements',
  cancelText: 'Cancel'
}

describe('requirement submit component', () => {
  test('ends the form with the reason, the button and the way out', () => {
    const $ = render('requirement-submit', { form })

    expect($('textarea[name="note"]').val()).toBe('Why')
    expect($('textarea[name="note"]').attr('maxlength')).toBeUndefined()
    expect($('[data-maxlength="500"]')).toHaveLength(1)
    expect($('[data-testid="requirement-submit"]').text().trim()).toBe(
      'Save changes'
    )
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      '/requirements'
    )
  })

  test('styles the button as the form asks', () => {
    const $ = render('requirement-submit', {
      form,
      submitClasses: 'govuk-button--warning'
    })

    expect(
      $('[data-testid="requirement-submit"]').hasClass('govuk-button--warning')
    ).toBe(true)
  })

  test('ends the form with no reason when the change asks for none', () => {
    const $ = render('requirement-submit', { form: { ...form, note: null } })

    expect($('textarea[name="note"]')).toHaveLength(0)
    expect($('[data-testid="requirement-submit"]')).toHaveLength(1)
  })
})
