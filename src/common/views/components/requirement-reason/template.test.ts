import { render } from '#test/utils.ts'

const reason = {
  label: 'Explain this change',
  hint: 'You must include an explanation for auditing purposes.',
  value: 'Why'
}

describe('requirement reason component', () => {
  test('asks for the reason as the change words it, counting to 500 characters', () => {
    const $ = render('requirement-reason', reason)

    expect($('label[for="note"]').text().trim()).toBe('Explain this change')
    expect($('label[for="note"]').hasClass('govuk-label--s')).toBe(true)
    expect($('#note-hint').text().trim()).toBe(
      'You must include an explanation for auditing purposes.'
    )
    expect($('textarea[name="note"]').val()).toBe('Why')
    expect($('[data-maxlength="500"]')).toHaveLength(1)
  })

  test('has no hint when the change gives none', () => {
    const $ = render('requirement-reason', { ...reason, hint: null })

    expect($('#note-hint')).toHaveLength(0)
  })

  test('shows a refused reason as its error', () => {
    const $ = render('requirement-reason', {
      ...reason,
      error: 'Enter a reason'
    })

    expect($('#note-error').text()).toContain('Enter a reason')
  })
})
