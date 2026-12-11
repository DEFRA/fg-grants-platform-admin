import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  encodedRequirementUrl,
  expectSummaryLinksResolve,
  gasError,
  requirementUrl,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  editRequirement,
  findRequirement,
  findRequirementsView
} from '../repositories/requirements.repository.ts'
import {
  incompleteOutcome,
  recordKeeping,
  removedBanner,
  removedSpecial,
  requirementDetail,
  requirementItem,
  requirementsOverview,
  specialTemplate
} from '../test-fixtures.ts'
import { everyTypeTemplate } from '../template-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirementsView: vi.fn(),
    findRequirement: vi.fn(),
    editRequirement: vi.fn()
  })
)

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

beforeEach(() => {
  kit.reset()
  vi.mocked(findRequirement).mockResolvedValue(requirementDetail())
  vi.mocked(findRequirementsView).mockResolvedValue(requirementsOverview())
})

afterAll(async () => {
  await kit.server.stop()
})

const values = {
  revision: '2',
  'p/dayMonth/windowStart-day': '1',
  'p/dayMonth/windowStart-month': '3',
  'p/dayMonth/windowEnd-day': '31',
  'p/dayMonth/windowEnd-month': '5',
  'p/number/minimumUnits': '30',
  'p/text/siteNote': '',
  note: 'Agreed on site.'
}

const keys = ($: ReturnType<typeof Object>, selector: string): string[] =>
  $(`${selector} .govuk-summary-list__key`)
    .map((_i: number, el: unknown) => $(el).text().trim())
    .get()

const detailWith = (
  requirement: Partial<Parameters<typeof requirementItem>[0]>
) => requirementDetail({ requirement: requirementItem(requirement) })

const conflict = gasError(412, {
  statusCode: 412,
  message: 'Stale',
  errorCode: 'REQUIREMENT_REVISION_CONFLICT',
  page: detailWith({
    revision: 3,
    parameterValues: {
      windowStart: { day: 1, month: 3 },
      windowEnd: { day: 30, month: 6 },
      minimumUnits: 40
    },
    text: 'Complete activity ACT1 between 1 March and 30 June with a minimum output of 40 units.',
    lastChange: { actorName: 'Sam Example', at: '2026-12-07T20:06:00.000Z' }
  }),
  mergedText:
    'Complete activity ACT1 between 1 March and 30 June with a minimum output of 30 units.',
  mergedValues: {
    windowStart: { day: 1, month: 3 },
    windowEnd: { day: 30, month: 6 },
    minimumUnits: 30
  }
})

describe('the requirement page', () => {
  test('is the requirement and its form: what it is, its wording as a preview, its values and its history', async () => {
    const { $, statusCode } = await kit.get(requirementUrl)

    expect(statusCode).toBe(200)
    expect($('title').text()).toContain(
      'ACT1 delivery window and minimum output - Agreement requirements'
    )
    expect(textOf($, '[data-testid="requirement-caption"]')).toBe(
      'Activity management requirement C12'
    )
    expect(textOf($, 'h1')).toBe('ACT1 delivery window and minimum output')
    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      requirementsUrl
    )
    expect(keys($, '[data-testid="requirement-summary"]')).toEqual([
      'Applies to',
      'Status'
    ])
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units.'
    )
    expect(
      JSON.parse(
        $('[data-testid="requirement-preview"]').attr(
          'data-requirement-preview'
        ) ?? ''
      )
    ).toHaveProperty('components')
    expect($('[data-testid="requirement-wording"]')).toHaveLength(0)
    expect($('input[name="revision"]').val()).toBe('2')
    expect(textOf($, '[data-testid="requirement-submit"]')).toBe('Save changes')
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      requirementsUrl
    )
    expect(textOf($, '[data-testid="requirement-other-changes"]')).toBe(
      'Split this requirement'
    )
    expect(
      $('[data-testid="requirement-other-changes"] > p.govuk-body > a')
    ).toHaveLength(1)
    expect(textOf($, '[data-testid="requirement-history-heading"]')).toBe(
      'Changed by Alex Example'
    )
    expect(textOf($, '[data-testid="requirement-history-when"]')).toBe(
      '4 December 2026 at 2:22pm'
    )
    expect($('h2:contains("History")')).toHaveLength(1)
    expect($('hr.govuk-section-break')).toHaveLength(1)
    expect(keys($, '[data-testid="requirement-history-entry"]')).toEqual([
      'Reason',
      'Now reads'
    ])
    expect(textOf($, '[data-testid="requirement-history-original"]')).toBe(
      'Complete activity ACT1 between 1 March and 31 May.'
    )
    expect(findRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:2'
    })
  })

  test('names the missing value, linked to its field, in a row of its own', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: {
          ...incompleteOutcome,
          missingParameterKeys: ['minimumUnits']
        }
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:3`)

    expect(keys($, '[data-testid="requirement-summary"]')).toEqual([
      'Applies to',
      'Status',
      'Missing value'
    ])
    expect(
      $('[data-testid="requirement-summary"] .govuk-summary-list__value')
        .eq(1)
        .text()
        .trim()
    ).toBe('Incomplete')
    expect(
      $('[data-testid="requirement-summary"] .govuk-summary-list__value')
        .eq(2)
        .text()
        .trim()
    ).toBe('Minimum output')
    expect($('[data-testid="requirement-summary"] a').attr('href')).toBe(
      '#param-minimumUnits'
    )
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Not complete yet.'
    )
  })

  test('lists each missing value on a line of its own when there are several', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ requirement: incompleteOutcome })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:3`)

    expect(keys($, '[data-testid="requirement-summary"]')).toEqual([
      'Applies to',
      'Status',
      'Missing values'
    ])
    expect(
      $('[data-testid="requirement-summary"] li')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['Earliest start date', 'Minimum output'])
    expect(
      $('[data-testid="requirement-summary"] a')
        .map((_i, el) => $(el).attr('href'))
        .get()
    ).toEqual(['#param-windowStart-day', '#param-minimumUnits'])
  })

  test('shows fixed wording on its own, saying why it cannot change', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ requirement: recordKeeping })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:1`)

    expect($('[data-testid="requirement-form"]')).toHaveLength(0)
    expect(textOf($, '[data-testid="requirement-wording"]')).toContain(
      'You must keep invoices'
    )
    expect(textOf($, '[data-testid="requirement-fixed"]')).toBe(
      'This wording is fixed and cannot be changed.'
    )
  })

  test('has no History, nor its section break, until the requirement changes', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ requirement: recordKeeping })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:1`)

    expect($('h2:contains("History")')).toHaveLength(0)
    expect($('hr.govuk-section-break')).toHaveLength(0)
    expect($('main').text()).not.toContain('No changes since')
  })

  test('offers Remove for an optional requirement', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      detailWith({ canRemove: true })
    )

    const { $ } = await kit.get(requirementUrl)

    expect(
      $('[data-testid="requirement-other-changes"] a')
        .map((_i, el) => $(el).attr('href'))
        .get()
    ).toEqual([
      `${encodedRequirementUrl}/split`,
      `${encodedRequirementUrl}/remove`
    ])
  })

  test('shows a view-only operator the wording without a form or other changes', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        access: 'view-only',
        editable: false,
        requirement: requirementItem({ canEdit: false, canSplit: false })
      })
    )

    const { $ } = await kit.get(requirementUrl)

    expect($('[data-testid="requirement-form"]')).toHaveLength(0)
    expect($('[data-testid="requirement-other-changes"]')).toHaveLength(0)
    expect($('[data-testid="requirement-fixed"]')).toHaveLength(0)
    expect(textOf($, '[data-testid="requirement-wording"]')).toContain(
      '25 units'
    )
  })

  test('shows a removed requirement with who removed it, and Restore', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: removedSpecial,
        templateDefinition: specialTemplate()
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:4`)

    expect(textOf($, '[data-testid="requirement-caption"]')).toBe(
      'Special conditions'
    )
    expect(keys($, '[data-testid="requirement-summary"]')).toEqual([
      'Applies to',
      'Status',
      'Removed'
    ])
    expect(textOf($, '[data-testid="requirement-summary"]')).toContain(
      'Status Removed Removed 5 December 2026 at 9:05am by Sam Example'
    )
    expect($('form').last().attr('action')).toBe(
      `${requirementsUrl}/requirement%3A4/restore`
    )
    expect(textOf($, '[data-testid="requirement-restore"]')).toBe(
      'Restore requirement'
    )
    expect($('[data-testid="requirement-added-again"]')).toHaveLength(0)
  })

  test('says why a removed requirement added again cannot be restored, linking to the new one', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: {
          ...removedSpecial,
          canRestore: false,
          addedAgain: {
            requirementId: 'requirement:12',
            subjectPlaces: 'parcels SX1000 0001 and SX1000 0003'
          }
        },
        templateDefinition: specialTemplate()
      })
    )

    const { $ } = await kit.get(`${requirementsUrl}/requirement:4`)

    expect($('[data-testid="requirement-restore"]')).toHaveLength(0)
    expect(textOf($, '[data-testid="requirement-added-again"]')).toBe(
      'This requirement cannot be restored because it has been added again for parcels SX1000 0001 and SX1000 0003. View the new requirement'
    )
    expect($('[data-testid="requirement-added-again"] a').attr('href')).toBe(
      `${requirementsUrl}/requirement%3A12`
    )
  })

  test('renders every parameter type with a label for each control', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: requirementItem({ parameterValues: {} }),
        templateDefinition: everyTypeTemplate()
      })
    )

    const { $ } = await kit.get(requirementUrl)

    $('[data-testid="requirement-form"]')
      .find('input:not([type="hidden"]), textarea, select')
      .each((_index, control) => {
        expect($(`label[for="${$(control).attr('id')}"]`)).toHaveLength(1)
      })
  })

  test('names the parcels a remove or restore of some of them covered, in the history', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      detailWith({
        history: [
          {
            action: 'restored',
            actorName: 'Sam Example',
            at: '2026-12-07T11:00:00.000Z',
            subjectPlaces: 'parcel SX1000 0003',
            wording: { changed: false, before: null, after: null },
            note: null
          },
          {
            action: 'removed',
            actorName: 'Sam Example',
            at: '2026-12-07T10:00:00.000Z',
            subjectPlaces: 'parcel SX1000 0003',
            wording: { changed: false, before: null, after: null },
            note: null
          }
        ]
      })
    )

    const { $ } = await kit.get(requirementUrl)

    expect(
      $('[data-testid="requirement-history-heading"]')
        .map((_i, el) => $(el).text())
        .get()
    ).toEqual([
      'Restored for parcel SX1000 0003 by Sam Example',
      'Removed from parcel SX1000 0003 by Sam Example'
    ])
  })
  test('shows the latest 3 changes and puts the older ones behind details', async () => {
    const change = (n: number) => ({
      action: 'edited' as const,
      actorName: 'Sam Example',
      at: `2026-12-0${n}T10:00:00.000Z`,
      subjectPlaces: null,
      wording: { changed: false, before: null, after: null },
      note: `Reason ${n}`
    })

    vi.mocked(findRequirement).mockResolvedValue(
      detailWith({
        history: [5, 4, 3, 2, 1].map(change),
        originalText: null
      })
    )

    const { $ } = await kit.get(requirementUrl)

    expect(
      $('[data-testid="requirement-history-heading"]').not(
        '[data-testid="requirement-history-older"] *'
      )
    ).toHaveLength(3)
    expect(
      textOf(
        $,
        '[data-testid="requirement-history-older"] .govuk-details__summary-text'
      )
    ).toBe('Show 2 older changes')
    expect(
      $(
        '[data-testid="requirement-history-older"] [data-testid="requirement-history-heading"]'
      )
    ).toHaveLength(2)
    expect($('[data-testid="requirement-history-original"]')).toHaveLength(0)
  })
})

describe('saving the requirement', () => {
  test('goes back to the view it came from, saying what the wording now reads', async () => {
    vi.mocked(editRequirement).mockResolvedValue({
      requirementId: 'requirement:2',
      changed: true
    })
    await kit.get(`${requirementsUrl}/tailored`)

    const { statusCode, location } = await kit.post(requirementUrl, values)
    const { $ } = await kit.get(location ?? '')

    expect(statusCode).toBe(303)
    expect(location).toBe(`${requirementsUrl}/tailored`)
    expect(editRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:2',
      revision: 2,
      parameterValues: {
        windowStart: { day: 1, month: 3 },
        windowEnd: { day: 31, month: 5 },
        minimumUnits: 30,
        siteNote: null
      },
      note: 'Agreed on site.'
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 delivery window and minimum output saved It now reads: Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units. View ACT1 delivery window and minimum output'
    )
    expect($('[data-testid="requirement-banner"] a').attr('href')).toBe(
      encodedRequirementUrl
    )
    expect($('[data-testid="requirement-banner"]').attr('role')).toBe('alert')
  })

  test('goes back with no banner when nothing changed', async () => {
    vi.mocked(editRequirement).mockResolvedValue({
      requirementId: 'requirement:2',
      changed: false
    })

    const { location } = await kit.post(requirementUrl, values)
    const { $ } = await kit.get(location ?? '')

    expect(location).toBe(requirementsUrl)
    expect($('[data-testid="requirement-banner"]')).toHaveLength(0)
  })

  test('shows what GAS refused on the fields, keeping what was typed', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(422, {
        statusCode: 422,
        message: 'Invalid',
        errorCode: 'INVALID_REQUIREMENT_PARAMETERS',
        fieldErrors: [
          {
            field: 'minimumUnits',
            message: 'Minimum output must be between 1 and 500 units'
          },
          {
            field: 'note',
            message: 'Reason must be 500 characters or fewer'
          }
        ],
        page: requirementDetail()
      })
    )

    const { $, statusCode } = await kit.post(requirementUrl, {
      ...values,
      'p/number/minimumUnits': '900'
    })

    expect(statusCode).toBe(422)
    expect($('title').text()).toContain('Error: ACT1 delivery window')
    expect(
      $('.govuk-error-summary__list a')
        .map((_i, el) => $(el).text())
        .get()
    ).toEqual([
      'Minimum output must be between 1 and 500 units',
      'Reason must be 500 characters or fewer'
    ])
    expectSummaryLinksResolve($)
    expect($('input[name="p/number/minimumUnits"]').val()).toBe('900')
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units.'
    )
    expect($('textarea[name="note"]').val()).toBe('Agreed on site.')
    expect($('input[name="revision"]').val()).toBe('2')
  })

  test('says the refused values give no wording when GAS sends none', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail(),
        mergedText: null,
        mergedValues: { minimumUnits: 'many' }
      })
    )

    const { $ } = await kit.post(requirementUrl, values)

    expect(
      textOf(
        $,
        '[data-testid="requirement-compare"] .govuk-summary-list__row:last-child'
      )
    ).toBe('If you save Not complete yet.')
  })

  test('compares their saved wording with what saving would give, holding the merged values', async () => {
    vi.mocked(editRequirement).mockRejectedValue(conflict)

    const { $, statusCode } = await kit.post(requirementUrl, values)

    expect(statusCode).toBe(412)
    expect(textOf($, '.govuk-error-summary__list')).toBe(
      'Sam Example changed this requirement at 8:06pm on 7 December 2026. Your changes have not been saved'
    )
    expectSummaryLinksResolve($)
    expect(textOf($, '[data-testid="requirement-compare"]')).toBe(
      'Saved by Sam Example, 8:06pm Complete activity ACT1 between 1 March and 30 June with a minimum output of 40 units. If you save Complete activity ACT1 between 1 March and 30 June with a minimum output of 30 units.'
    )
    expect(keys($, '[data-testid="requirement-summary"]')).toEqual([
      'Applies to',
      'Status'
    ])
    expect($('input[name="p/dayMonth/windowEnd-day"]').val()).toBe('30')
    expect($('input[name="p/dayMonth/windowEnd-month"]').val()).toBe('6')
    expect($('input[name="p/number/minimumUnits"]').val()).toBe('30')
    expect($('textarea[name="note"]').val()).toBe('Agreed on site.')
    expect($('input[name="revision"]').val()).toBe('3')
    expect(textOf($, '[data-testid="requirement-submit"]')).toBe(
      'Save my changes'
    )
    expect(textOf($, '[data-testid="requirement-cancel"]')).toBe(
      'Keep their changes'
    )
  })

  test.each([
    [
      'removed',
      'REQUIREMENT_ALREADY_REMOVED',
      requirementsOverview({
        requirements: [{ ...removedBanner, id: 'requirement:2' }]
      }),
      'Important Your change to Additional special condition was not saved Sam Example removed this requirement at 9:05am on 5 December 2026, so it cannot be changed. View the removed requirement'
    ],
    [
      'no longer editable',
      'REQUIREMENT_NOT_EDITABLE',
      requirementsOverview(),
      'Important Your change to ACT1 delivery window and minimum output was not saved This requirement can no longer be changed. View ACT1 delivery window and minimum output'
    ]
  ])(
    'goes back to the overview saying why a %s requirement was not changed',
    async (_case, errorCode, overview, banner) => {
      vi.mocked(editRequirement).mockRejectedValue(
        gasError(409, { statusCode: 409, message: 'No', errorCode })
      )
      vi.mocked(findRequirementsView).mockResolvedValue(overview)

      const { location } = await kit.post(requirementUrl, values)
      const { $ } = await kit.get(location ?? '')

      expect(textOf($, '[data-testid="requirement-banner"]')).toBe(banner)
    }
  )

  test('says who removed it when it was removed in another tab under the save', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({
          requirement: { ...removedSpecial, id: 'requirement:2' }
        })
      })
    )
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [{ ...removedBanner, id: 'requirement:2' }]
      })
    )

    const { location } = await kit.post(requirementUrl, values)
    const { $ } = await kit.get(location ?? '')

    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Important Your change to Additional special condition was not saved Sam Example removed this requirement at 9:05am on 5 December 2026, so it cannot be changed. View the removed requirement'
    )
  })

  test.each([
    `${requirementsUrl}/history`,
    `${requirementsUrl}/requirement:0`,
    `${requirementsUrl}/foo/split`,
    `${requirementsUrl}/changes/next`
  ])('%s is a page that does not exist', async (url) => {
    const { statusCode } = await kit.get(url)

    expect(statusCode).toBe(404)
    expect(findRequirement).not.toHaveBeenCalled()
  })

  test('a form that cannot be read is still a bad request', async () => {
    const { statusCode } = await kit.post(requirementUrl, {
      note: 'x'.repeat(10001)
    })

    expect(statusCode).toBe(400)
  })

  test('says the requirement can no longer be changed when the agreement left draft under the save', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        agreement: {
          agreementNumber: 'AGR900000001',
          state: 'offered',
          requirementsEditable: false
        }
      })
    )

    const { location } = await kit.post(requirementUrl, values)
    const { $ } = await kit.get(location ?? '')

    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Important Your change to ACT1 delivery window and minimum output was not saved This requirement can no longer be changed. View ACT1 delivery window and minimum output'
    )
    expect(textOf($, '[data-testid="requirements-locked"]')).toContain(
      'This agreement is offered, so its requirements cannot be changed'
    )
  })

  test('refuses a view-only operator', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(403, { errorCode: 'REQUIREMENTS_ACCESS_DENIED' })
    )

    const { statusCode } = await kit.post(requirementUrl, values)

    expect(statusCode).toBe(403)
  })
})
