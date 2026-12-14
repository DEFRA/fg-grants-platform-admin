import { render } from '#test/utils.ts'

describe('requirement wording component', () => {
  test('shows the wording under its heading', () => {
    const $ = render('requirement-wording', {
      id: 'wording',
      heading: 'Wording',
      text: 'Keep <records>.'
    })

    expect($('h2#wording').text()).toBe('Wording')
    expect($('[data-testid="requirement-wording"]').text()).toBe(
      'Keep <records>.'
    )
    expect($('[data-requirement-preview]')).toHaveLength(0)
  })

  test('is a live preview carrying its template, showing the wording the page loaded', () => {
    const $ = render('requirement-wording', {
      id: 'wording',
      heading: 'Wording',
      text: 'Keep <records>.',
      preview: { template: '{"a":"\\"b"}' }
    })
    const preview = $('[data-testid="requirement-preview"]')

    expect($('h2#wording').text()).toBe('Wording')
    expect(preview.text()).toBe('Keep <records>.')
    expect(preview.attr('aria-live')).toBe('polite')
    expect(preview.attr('data-requirement-preview')).toBe('{"a":"\\"b"}')
    expect($('[hidden]')).toHaveLength(0)
  })
})
