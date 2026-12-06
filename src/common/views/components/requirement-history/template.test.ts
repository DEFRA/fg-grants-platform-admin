import { render } from '#test/utils.ts'

const entry = (heading: string, rows = [] as object[]) => ({
  heading,
  when: '7 December 2026 at 8:06pm',
  rows
})

const changed = entry('Changed by Alex Example', [
  { key: { text: 'Reason' }, value: { text: 'Agreed on the visit' } },
  { key: { text: 'Now reads' }, value: { text: '<script>alert(1)</script>' } }
])

describe('requirement history component', () => {
  test('gives each change its heading and date, and a list only when it has rows', () => {
    const $ = render('requirement-history', {
      latest: [changed, entry('Removed by Alex Example')],
      older: null,
      originalText: null
    })

    expect($('h2').text()).toBe('History')
    expect(
      $('[data-testid="requirement-history-heading"]')
        .map((_index, heading) => $(heading).text())
        .get()
    ).toEqual(['Changed by Alex Example', 'Removed by Alex Example'])
    expect($('[data-testid="requirement-history-when"]').first().text()).toBe(
      '7 December 2026 at 8:06pm'
    )
    expect($('[data-testid="requirement-history-entry"]')).toHaveLength(1)
    expect($('.govuk-summary-list__key').first().text().trim()).toBe('Reason')
    expect($('details')).toHaveLength(0)
    expect($('h3:contains("Original wording")')).toHaveLength(0)
  })

  test('puts older changes in a details component, then the original wording', () => {
    const $ = render('requirement-history', {
      latest: [changed],
      older: {
        label: 'Show 1 older change',
        entries: [entry('Added by Alex Example')]
      },
      originalText: 'Complete activity ACT1 between 1 March and 31 May.'
    })

    expect(
      $(
        '[data-testid="requirement-history-older"] .govuk-details__summary-text'
      )
        .text()
        .trim()
    ).toBe('Show 1 older change')
    expect(
      $(
        '[data-testid="requirement-history-older"] [data-testid="requirement-history-heading"]'
      ).text()
    ).toBe('Added by Alex Example')
    expect($('h3').last().text()).toBe('Original wording')
    expect($('[data-testid="requirement-history-original"]').text()).toBe(
      'Complete activity ACT1 between 1 March and 31 May.'
    )
  })

  test('escapes the wording', () => {
    const $ = render('requirement-history', {
      latest: [changed],
      older: null,
      originalText: '<b>first</b>'
    })

    expect($('script, b')).toHaveLength(0)
    expect($('.govuk-summary-list__value').last().text().trim()).toBe(
      '<script>alert(1)</script>'
    )
  })
})
