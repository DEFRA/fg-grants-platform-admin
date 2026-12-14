import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  encodedRequirementUrl,
  expectSummaryLinksResolve,
  gasError,
  requirementUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  findRequirement,
  findRequirementsView,
  splitRequirement
} from '../repositories/requirements.repository.ts'
import {
  bannerRequirement,
  requirementDetail,
  requirementItem,
  requirementsOverview
} from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirement: vi.fn(),
    findRequirementsView: vi.fn(),
    splitRequirement: vi.fn()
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

const splitUrl = `${requirementUrl}/split`

const splitValues = {
  revision: '2',
  subjectRefs: ['action:3'],
  'p/dayMonth/windowStart-day': '1',
  'p/dayMonth/windowStart-month': '4',
  'p/dayMonth/windowEnd-day': '31',
  'p/dayMonth/windowEnd-month': '5',
  'p/number/minimumUnits': '25'
}

const stale = gasError(412, {
  errorCode: 'REQUIREMENT_REVISION_CONFLICT',
  page: requirementDetail({
    requirement: requirementItem({
      revision: 3,
      lastChange: { actorName: 'Sam Example', at: '2026-12-07T20:06:00.000Z' }
    })
  })
})

const allProblems = (fieldErrors: { field: string; message: string }[]) =>
  gasError(422, {
    errorCode: 'INVALID_REQUIREMENT_SUBJECTS',
    fieldErrors,
    page: requirementDetail({
      requirement: requirementItem({ canRemove: true })
    })
  })

const summaryOf = ($: Awaited<ReturnType<RouteKit['get']>>['$']) =>
  $('.govuk-error-summary__list a')
    .map((_i, el) => `${$(el).attr('href')} ${$(el).text()}`)
    .get()

describe('split', () => {
  test('asks which parcels need different values, and those values', async () => {
    const { $, statusCode } = await kit.get(splitUrl)

    expect(statusCode).toBe(200)
    expect(textOf($, '.govuk-caption-l')).toBe(
      'C12 ACT1 delivery window and minimum output'
    )
    expect(textOf($, 'h1')).toBe('Split this requirement')
    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      encodedRequirementUrl
    )
    expect(textOf($, '#wording-now + .govuk-inset-text')).toContain('25 units')
    expect(textOf($, 'fieldset:has([name="subjectRefs"]) legend')).toBe(
      'Which parcels need different values?'
    )
    expect(
      $('[data-testid="requirement-subjects"] label')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['Parcel SX1000 0001', 'Parcel SX1000 0003'])
    expect(
      textOf($, '#param-minimumUnits-label, label[for="param-minimumUnits"]')
    ).toBe('Minimum output on those parcels')
    expect(textOf($, '#wording')).toBe('Wording for those parcels')
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units.'
    )
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      encodedRequirementUrl
    )
  })

  test('goes back to the requirement, saying nothing, when it cannot be split', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ requirement: requirementItem({ canSplit: false }) })
    )

    const { statusCode, location } = await kit.get(splitUrl)

    expect(statusCode).toBe(303)
    expect(location).toBe(encodedRequirementUrl)
  })

  test('says which parcels moved and which stayed', async () => {
    vi.mocked(splitRequirement).mockResolvedValue({
      requirementId: 'requirement:2',
      splitRequirementId: 'requirement:9'
    })
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [
          bannerRequirement({
            subjectCount: 1,
            subjectsShort: 'ACT1 on parcel SX1000 0001',
            subjectPlaces: 'parcel SX1000 0001'
          }),
          bannerRequirement({
            id: 'requirement:9',
            subjectCount: 1,
            subjectsShort: 'ACT1 on parcel SX1000 0003',
            subjectPlaces: 'parcel SX1000 0003',
            splitValues: '1 April to 31 May, at least 25 units'
          })
        ]
      })
    )

    const { location } = await kit.post(splitUrl, {
      ...splitValues,
      note: 'Later on this parcel.'
    })
    const { $ } = await kit.get(location ?? '')

    expect(splitRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:2',
      revision: 2,
      subjectRefs: ['action:3'],
      parameterValues: {
        windowStart: { day: 1, month: 4 },
        windowEnd: { day: 31, month: 5 },
        minimumUnits: 25
      },
      note: 'Later on this parcel.'
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 delivery window and minimum output split Parcel SX1000 0003 now has its own requirement recording 1 April to 31 May, at least 25 units. Parcel SX1000 0001 keeps the original.'
    )
  })

  test('shows the subjects field again when none were ticked', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_SPLIT_SUBJECTS',
        fieldErrors: [
          {
            field: 'subjectRefs',
            message: 'Select the parcels that need different values'
          }
        ],
        page: requirementDetail()
      })
    )
    const { subjectRefs: _none, ...noneTicked } = splitValues

    const { $, statusCode } = await kit.post(splitUrl, noneTicked)

    expect(statusCode).toBe(422)
    expect(vi.mocked(splitRequirement).mock.calls[0]?.[0].subjectRefs).toEqual(
      []
    )
    expect(textOf($, '.govuk-error-summary__list a')).toBe(
      'Select the parcels that need different values'
    )
    expect($('.govuk-error-summary__list a').attr('href')).toBe('#subjectRefs')
    expectSummaryLinksResolve($)
    expect(textOf($, '#subjectRefs-error')).toContain(
      'Select the parcels that need different values'
    )
    expect($('input[name="subjectRefs"]:checked')).toHaveLength(0)
    expect($('input[name="p/dayMonth/windowStart-month"]').val()).toBe('4')
  })

  test('puts a refusal of the values on the first parameter, keeping the ticks', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_PARAMETERS',
        fieldErrors: [
          {
            field: 'windowStart',
            message: 'Change at least one value for the parcels you split off'
          }
        ],
        page: requirementDetail()
      })
    )

    const { $ } = await kit.post(splitUrl, splitValues)

    expect($('.govuk-error-summary__list a').attr('href')).toBe(
      '#param-windowStart-day'
    )
    expectSummaryLinksResolve($)
    expect($('input[name="subjectRefs"]:checked').val()).toBe('action:3')
  })

  test('asks the operator to check a change saved meanwhile, keeping what they typed', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(stale)

    const { $, statusCode } = await kit.post(splitUrl, splitValues)

    expect(statusCode).toBe(412)
    expect(textOf($, '.govuk-error-summary__list')).toBe(
      'Sam Example changed this requirement at 8:06pm on 7 December 2026. Check it before you split it.'
    )
    expectSummaryLinksResolve($)
    expect($('input[name="revision"]').val()).toBe('3')
    expect($('input[name="subjectRefs"]:checked').val()).toBe('action:3')
  })

  test('says the requirement was removed meanwhile', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'REQUIREMENT_ALREADY_REMOVED' })
    )

    const { location } = await kit.post(splitUrl, splitValues)
    const { $ } = await kit.get(location ?? '')

    expect(textOf($, '[data-testid="requirement-banner"]')).toContain(
      'Your change to ACT1 delivery window and minimum output was not saved'
    )
  })

  test('split shows the subjects, the values and the reason together, in form order', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      allProblems([
        {
          field: 'subjectRefs',
          message: 'Select the parcels that need different values'
        },
        {
          field: 'minimumUnits',
          message: 'Minimum output must be 500 or less'
        },
        {
          field: 'note',
          message: 'Reason must be 500 characters or fewer'
        }
      ])
    )

    const { $ } = await kit.post(splitUrl, { ...splitValues, subjectRefs: [] })

    expect(summaryOf($)).toEqual([
      '#subjectRefs Select the parcels that need different values',
      '#param-minimumUnits Minimum output must be 500 or less',
      '#note Reason must be 500 characters or fewer'
    ])
    expectSummaryLinksResolve($)
    expect(textOf($, '#subjectRefs-error')).toContain('Select the parcels')
    expect(textOf($, '#param-minimumUnits-error')).toContain('500 or less')
    expect(textOf($, '#note-error')).toContain('500 characters or fewer')
  })
})

describe('when GAS cannot say what the operator’s roles are', () => {
  const rolesUnavailable = () =>
    gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })

  beforeEach(() => {
    vi.mocked(findRequirement).mockRejectedValue(rolesUnavailable())
    vi.mocked(splitRequirement).mockRejectedValue(rolesUnavailable())
  })

  test.each([
    ['GET', splitUrl, {}],
    ['POST', splitUrl, splitValues]
  ] as const)('%s %s says so', async (method, url, payload) => {
    const { $, statusCode } =
      method === 'GET' ? await kit.get(url) : await kit.post(url, payload)

    expect(statusCode).toBe(503)
    expect($('h1').text()).not.toBe('')
  })
})
