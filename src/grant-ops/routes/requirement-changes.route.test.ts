import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  gasError,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import { findRequirementChanges } from '../repositories/requirements.repository.ts'
import { requirementChangesPage } from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirementChanges: vi.fn()
  })
)

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

beforeEach(() => {
  kit.reset()
  vi.mocked(findRequirementChanges).mockResolvedValue(requirementChangesPage())
})

afterAll(async () => {
  await kit.server.stop()
})

describe('the page history', () => {
  test('lists every change newest first, as a card each', async () => {
    const { $, statusCode } = await kit.get(`${requirementsUrl}/changes`)

    expect(statusCode).toBe(200)
    expect(textOf($, 'h1')).toBe('Changes to these requirements')
    expect(textOf($, '[data-testid="requirement-changes-count"]')).toBe(
      '3 changes, newest first.'
    )
    expect(
      textOf($, '.govuk-summary-card__title').startsWith(
        'Additional special condition'
      )
    ).toBe(true)
    expect(
      $('[data-testid="requirement-change"]')
        .first()
        .find('.govuk-summary-list__key')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['Change', 'Who', 'When', 'Applies to', 'Before'])
    expect(
      $('.govuk-summary-card__actions a')
        .first()
        .text()
        .replace(/\s+/g, ' ')
        .trim()
    ).toBe('View (Additional special condition)')
  })

  test('says when nothing has changed', async () => {
    vi.mocked(findRequirementChanges).mockResolvedValue(
      requirementChangesPage({ count: 0, changes: [] })
    )

    const { $ } = await kit.get(`${requirementsUrl}/changes`)

    expect(textOf($, '[data-testid="requirement-changes-none"]')).toBe(
      'No changes since the agreement was drafted.'
    )
  })

  test('asks GAS for the page, and links the pages GAS counts', async () => {
    vi.mocked(findRequirementChanges).mockResolvedValue(
      requirementChangesPage({ count: 51, page: 2, pageCount: 2 })
    )

    const { $ } = await kit.get(`${requirementsUrl}/changes/2`)

    expect(findRequirementChanges).toHaveBeenCalledWith(
      { code: 'example-grant', clientRef: 'EGR-2026-00142' },
      2
    )
    expect(textOf($, '[data-testid="requirement-changes-count"]')).toBe(
      '51 changes, newest first.'
    )
    expect($('title').text()).toContain(
      'Changes to these requirements (page 2 of 2) - Agreement requirements'
    )
    expect($('.govuk-pagination__prev a').attr('href')).toBe(
      `${requirementsUrl}/changes`
    )
    expect($('.govuk-pagination__next')).toHaveLength(0)
  })

  test('gives page 1 one address, and none to a page past the last', async () => {
    vi.mocked(findRequirementChanges).mockRejectedValue(
      gasError(404, { errorCode: 'REQUIREMENT_CHANGES_PAGE_NOT_FOUND' })
    )

    const past = await kit.get(`${requirementsUrl}/changes/3`)
    const one = await kit.get(`${requirementsUrl}/changes/1`)

    expect(past.statusCode).toBe(404)
    expect(one.statusCode).toBe(303)
    expect(one.location).toBe(`${requirementsUrl}/changes`)
  })

  test('names a partial removal and shows the wording it took away', async () => {
    const [removal] = requirementChangesPage().changes

    vi.mocked(findRequirementChanges).mockResolvedValue(
      requirementChangesPage({
        changes: [
          {
            ...removal,
            entry: { ...removal.entry, subjectPlaces: 'parcel SX1000 0003' }
          }
        ]
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/changes`)

    expect(
      $('[data-testid="requirement-change"] .govuk-summary-list__key')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['Change', 'Who', 'When', 'Applies to', 'Before'])
    expect(
      textOf(
        $,
        '[data-testid="requirement-change"] .govuk-summary-list__row:first-child .govuk-summary-list__value'
      )
    ).toBe('Removed from parcel SX1000 0003')
  })

  test.each([
    [
      'a note on unchanged wording says so',
      'edited',
      {
        changed: false,
        before: { incomplete: false, text: 'Same.' },
        after: { incomplete: false, text: 'Same.' }
      },
      ['Change', 'Who', 'When', 'Applies to', 'Wording']
    ],
    [
      'a split source, whose wording the split leaves alone, says it did not change',
      'split',
      { changed: false, before: null, after: null },
      ['Change', 'Who', 'When', 'Applies to', 'Wording']
    ],
    [
      'a restore shows only the wording it brought back',
      'restored',
      {
        changed: true,
        before: { incomplete: false, text: 'Gone.' },
        after: { incomplete: false, text: 'Back.' }
      },
      ['Change', 'Who', 'When', 'Applies to', 'After']
    ],
    [
      'a removal shows only the wording it took away',
      'removed',
      {
        changed: true,
        before: { incomplete: false, text: 'Gone.' },
        after: { incomplete: false, text: 'Back.' }
      },
      ['Change', 'Who', 'When', 'Applies to', 'Before']
    ]
  ] as const)('%s', async (_case, action, wording, keys) => {
    const [first] = requirementChangesPage().changes

    vi.mocked(findRequirementChanges).mockResolvedValue(
      requirementChangesPage({
        changes: [{ ...first, entry: { ...first.entry, action, wording } }]
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/changes`)

    expect(
      $('[data-testid="requirement-change"] .govuk-summary-list__key')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(keys)
  })
})
