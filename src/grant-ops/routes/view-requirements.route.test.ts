import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  gasError,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  findRequirementChanges,
  findRequirementsView
} from '../repositories/requirements.repository.ts'
import {
  requirementChangesPage,
  requirementsOverview
} from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirementChanges: vi.fn(),
    findRequirementsView: vi.fn()
  })
)

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

beforeEach(() => {
  kit.reset()
  vi.mocked(findRequirementsView).mockResolvedValue(requirementsOverview())
  vi.mocked(findRequirementChanges).mockResolvedValue(requirementChangesPage())
})

afterAll(async () => {
  await kit.server.stop()
})

const gateItems = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `requirement:${index + 10}`,
    name: `Outcome ${index + 1}`,
    subjectsShort: 'ACT1 on parcel SX1000 0001',
    missingCount: index + 1
  }))

describe('the overview views', () => {
  test('redirects an anonymous user to login', async () => {
    const { statusCode, headers } = await kit.server.inject({
      method: 'GET',
      url: requirementsUrl
    })

    expect(statusCode).toBe(302)
    expect(headers.location).toBe('/auth/login')
  })

  test('shows the agreement, its gate, the views and a task list by category', async () => {
    const { $, statusCode } = await kit.get(requirementsUrl)

    expect(statusCode).toBe(200)
    expect($('title').text()).toContain('Agreement requirements |')
    expect($('title').text()).not.toContain(
      'Agreement requirements - Agreement requirements'
    )
    expect(textOf($, 'h1[data-testid="requirements-heading"]')).toBe(
      'Agreement requirements'
    )
    expect(textOf($, '[data-testid="requirements-agreement"]')).toBe(
      'Agreement AGR900000001 Status Draft'
    )
    expect(textOf($, '[data-testid="requirements-gate"]')).toContain(
      '1 requirement needs values before this agreement can be offered'
    )
    expect(textOf($, '[data-testid="requirements-gate"] li')).toBe(
      'Expected outcome by target year for ACT1 on parcel SX1000 0001 (2 values missing)'
    )
    expect($('[data-testid="requirements-gate"] li a').attr('href')).toBe(
      `${requirementsUrl}/requirement%3A3`
    )
    expect($('[data-testid="requirements-add"]').attr('href')).toBe(
      `${requirementsUrl}/add`
    )
    expect(
      $('h2.govuk-heading-m')
        .map((_i, el) => $(el).text())
        .get()
    ).toEqual([
      'General conditions',
      'Activity management',
      'Expected outcomes',
      'Special conditions'
    ])
    expect(
      $('.govuk-task-list__item').first().text().replace(/\s+/g, ' ').trim()
    ).toBe('G1 Keep delivery records Whole agreement Complete')
    expect(textOf($, '.govuk-task-list__status strong.govuk-tag')).toBe(
      'Incomplete'
    )
    expect(textOf($, '[data-testid="requirements-changes"]')).toBe(
      'See all 3 changes to these requirements'
    )
  })

  test('names one action across several parcels as one', async () => {
    const { $ } = await kit.get(requirementsUrl)

    expect(
      $('.govuk-task-list__hint')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toContain(
      'ACT1 Standard funded activity, parcels SX1000 0001 and SX1000 0003'
    )
  })

  test('marks the current view and leaves empty views unlinked', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        viewCounts: { all: 4, incomplete: 1, tailored: 0, added: 0, removed: 1 }
      })
    )

    const { $ } = await kit.get(requirementsUrl)
    const views = $('[data-testid="requirements-views"]')

    expect(
      views
        .find('[aria-current="page"]')
        .map((_i, el) => $(el).text())
        .get()
    ).toEqual(['Category', 'All (4)'])
    expect(
      views
        .find('a')
        .map((_i, el) => $(el).attr('href'))
        .get()
    ).toEqual([
      `${requirementsUrl}/by-subject`,
      `${requirementsUrl}/incomplete`,
      `${requirementsUrl}/removed`
    ])
    expect(views.find('span:contains("Tailored (0)")')).toHaveLength(1)
  })

  test.each([
    ['', 'category', 'all', 'Agreement requirements'],
    ['/incomplete', 'category', 'incomplete', 'Incomplete requirements'],
    ['/tailored', 'category', 'tailored', 'Tailored requirements'],
    ['/added', 'category', 'added', 'Added requirements'],
    ['/removed', 'category', 'removed', 'Removed requirements'],
    [
      '/by-subject/removed',
      'subject',
      'removed',
      'Removed requirements by parcel'
    ]
  ])(
    'asks GAS for the view %s shows',
    async (path, grouping, show, heading) => {
      const { $ } = await kit.get(`${requirementsUrl}${path}`)

      expect(findRequirementsView).toHaveBeenCalledWith(
        { code: 'example-grant', clientRef: 'EGR-2026-00142' },
        { grouping, show }
      )
      expect(textOf($, 'h1')).toBe(heading)
    }
  )

  test.each([
    [
      'by the noun the grant gives its subjects',
      { one: 'parcel', other: 'parcels' },
      'Parcel',
      'Agreement requirements by parcel'
    ],
    [
      'by what it applies to when the grant gives no one noun',
      null,
      'What it applies to',
      'Agreement requirements by what it applies to'
    ]
  ])(
    'names the subject grouping %s',
    async (_name, subjectNoun, option, heading) => {
      vi.mocked(findRequirementsView).mockResolvedValue(
        requirementsOverview({ subjectNoun })
      )

      const category = await kit.get(requirementsUrl)
      const bySubject = await kit.get(`${requirementsUrl}/by-subject`)

      expect(
        textOf(
          category.$,
          `[data-testid="requirements-views"] a[href="${requirementsUrl}/by-subject"]`
        )
      ).toBe(option)
      expect(textOf(bySubject.$, 'h1')).toBe(heading)
    }
  )

  test('says when a view has nothing to show', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({ groups: [] })
    )

    const { $ } = await kit.get(`${requirementsUrl}/added`)

    expect(textOf($, '[data-testid="requirements-empty"]')).toBe(
      'No requirements have been added.'
    )
  })

  test('shows each group and row as GAS lays them out', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        groups: [
          {
            heading: 'ACT1 Standard funded activity, parcel SX1000 0001',
            rows: [
              {
                id: 'requirement:2',
                name: 'C12 ACT1 delivery window and minimum output',
                hint: 'Activity management',
                status: 'tailored'
              }
            ]
          },
          {
            heading: 'Whole agreement',
            rows: [
              {
                id: 'requirement:4',
                name: 'Additional special condition',
                hint: 'Special conditions',
                status: 'removed'
              }
            ]
          }
        ]
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/by-subject`)

    expect(
      $('h2.govuk-heading-m')
        .map((_i, el) => $(el).text())
        .get()
    ).toEqual([
      'ACT1 Standard funded activity, parcel SX1000 0001',
      'Whole agreement'
    ])
    expect(
      $('.govuk-task-list__item')
        .map((_i, el) => $(el).text().replace(/\s+/g, ' ').trim())
        .get()
    ).toEqual([
      'C12 ACT1 delivery window and minimum output Activity management Tailored',
      'Additional special condition Special conditions Removed'
    ])
    expect($('.govuk-task-list__link').last().attr('href')).toBe(
      `${requirementsUrl}/requirement%3A4`
    )
  })

  test('keeps the grouping when the Show choice changes', async () => {
    const { $ } = await kit.get(`${requirementsUrl}/by-subject/incomplete`)

    expect(textOf($, 'h1')).toBe('Incomplete requirements by parcel')
    expect(
      $('[data-testid="requirements-views"] a:contains("All")').attr('href')
    ).toBe(`${requirementsUrl}/by-subject`)
  })

  test('lists five incomplete requirements and links to the rest', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        gate: { incompleteCount: 6, items: gateItems(5) }
      })
    )

    const { $ } = await kit.get(requirementsUrl)
    const gate = $('[data-testid="requirements-gate"]')

    expect(gate.find('li')).toHaveLength(5)
    expect(textOf($, '[data-testid="requirements-gate"] li:first-child')).toBe(
      'Outcome 1 for ACT1 on parcel SX1000 0001 (1 value missing)'
    )
    expect(
      gate.find('a:contains("See all 6 incomplete requirements")').attr('href')
    ).toBe(`${requirementsUrl}/incomplete`)
  })

  test('shows nothing in place of the gate when none is incomplete', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        gate: { incompleteCount: 0, items: [] }
      })
    )

    const { $ } = await kit.get(requirementsUrl)

    expect($('[data-testid="requirements-gate"]')).toHaveLength(0)
    expect($('main').text()).not.toContain('are complete')
  })

  test('tells a view-only operator, and offers no add', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        access: 'view-only',
        canAdd: false
      })
    )

    const { $ } = await kit.get(requirementsUrl)

    expect(textOf($, '[data-testid="requirements-view-only"]')).toBe(
      'You can view these requirements but you cannot change them.'
    )
    expect($('[data-testid="requirements-add"]')).toHaveLength(0)
    expect($('[data-testid="requirements-gate"]')).toHaveLength(1)
  })

  test('says a locked agreement can no longer change, in place of the gate', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        agreement: {
          agreementNumber: 'AGR900000001',
          state: 'withdrawn',
          requirementsEditable: false
        },
        canAdd: false,
        gate: null
      })
    )

    const { $ } = await kit.get(requirementsUrl)

    expect(textOf($, '[data-testid="requirements-locked"]')).toBe(
      'Important This agreement is withdrawn, so its requirements cannot be changed'
    )
    expect(textOf($, '[data-testid="requirements-agreement"]')).toContain(
      'Status Withdrawn'
    )
    expect($('[data-testid="requirements-gate"]')).toHaveLength(0)
    expect($('[data-testid="requirements-add"]')).toHaveLength(0)
  })

  test('shows nothing but the heading and why before the agreement exists', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        agreement: null,
        canAdd: false,
        groups: [],
        gate: null,
        changeCount: 0,
        requirements: []
      })
    )

    const { $ } = await kit.get(requirementsUrl)

    expect(textOf($, '[data-testid="requirements-no-agreement"]')).toBe(
      'There is no draft agreement for this application yet.'
    )
    expect($('[data-testid="requirements-views"]')).toHaveLength(0)
    expect($('[data-testid="requirements-agreement"]')).toHaveLength(0)
  })

  test('explains when Caseworking roles cannot be determined', async () => {
    vi.mocked(findRequirementsView).mockRejectedValue(
      gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })
    )

    const { $, statusCode } = await kit.get(requirementsUrl)

    expect(statusCode).toBe(503)
    expect($('h1').text()).not.toContain('Agreement requirements')
  })

  test('refuses an operator GAS hides requirements from', async () => {
    vi.mocked(findRequirementsView).mockRejectedValue(
      gasError(403, { errorCode: 'REQUIREMENTS_ACCESS_DENIED' })
    )

    const { statusCode } = await kit.get(requirementsUrl)

    expect(statusCode).toBe(403)
  })
})

describe('the remembered view', () => {
  test('Back and Cancel on a requirement go to the view last looked at', async () => {
    await kit.get(`${requirementsUrl}/by-subject/removed`)

    const { $ } = await kit.get(`${requirementsUrl}/changes`)

    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      `${requirementsUrl}/by-subject/removed`
    )
  })

  test('goes back to the overview when the session remembers no view', async () => {
    const { $ } = await kit.get(`${requirementsUrl}/changes`)

    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      requirementsUrl
    )
  })
})
