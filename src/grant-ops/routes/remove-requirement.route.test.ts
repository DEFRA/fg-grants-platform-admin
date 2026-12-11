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
  findRequirement,
  findRequirementsView,
  removeRequirement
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
    removeRequirement: vi.fn()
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

const removeUrl = `${requirementUrl}/remove`

const removable = () =>
  requirementItem({ canRemove: true, canRemoveSome: true })

const allProblems = (fieldErrors: { field: string; message: string }[]) =>
  gasError(422, {
    errorCode: 'INVALID_REQUIREMENT_SUBJECTS',
    fieldErrors,
    page: requirementDetail({
      requirement: removable()
    })
  })

const summaryOf = ($: Awaited<ReturnType<RouteKit['get']>>['$']) =>
  $('.govuk-error-summary__list a')
    .map((_i, el) => `${$(el).attr('href')} ${$(el).text()}`)
    .get()

describe('remove', () => {
  beforeEach(() => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: removable()
      })
    )
  })

  test('asks to confirm, saying it can be restored', async () => {
    const { $ } = await kit.get(removeUrl)

    expect(textOf($, 'h1')).toBe('Remove this requirement?')
    expect(textOf($, '.govuk-caption-l')).toBe(
      'C12 ACT1 delivery window and minimum output'
    )
    expect(textOf($, '.govuk-body')).toContain(
      'It will not be in the agreement for those parcels. You can restore it until the agreement is offered.'
    )
    expect(
      $('[data-testid="requirement-submit"]').hasClass('govuk-button--warning')
    ).toBe(true)
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      encodedRequirementUrl
    )
    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      encodedRequirementUrl
    )
  })

  test('goes back to the requirement when it cannot be removed', async () => {
    vi.mocked(findRequirement).mockResolvedValue(requirementDetail())

    const { location } = await kit.get(removeUrl)

    expect(location).toBe(encodedRequirementUrl)
  })

  test('says what it no longer applies to, with a way to restore it', async () => {
    vi.mocked(removeRequirement).mockResolvedValue({
      requirementId: 'requirement:2'
    })
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [bannerRequirement()]
      })
    )

    const { location } = await kit.post(removeUrl, {
      revision: '2',
      note: 'Not needed.'
    })
    const { $ } = await kit.get(location ?? '')

    expect(removeRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:2',
      revision: 2,
      subjectRefs: null,
      note: 'Not needed.'
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 delivery window and minimum output removed It no longer applies to ACT1 on parcels SX1000 0001 and SX1000 0003. Restore it'
    )
    expect($('[data-testid="requirement-banner"] a').attr('href')).toBe(
      encodedRequirementUrl
    )
  })

  test('asks which parcels to remove it from when it covers several, none ticked', async () => {
    const { $ } = await kit.get(removeUrl)

    expect(textOf($, 'fieldset:has([name="subjectRefs"]) legend')).toBe(
      'Which parcels do you want to remove it from?'
    )
    expect(
      $('[data-testid="requirement-subjects"] label')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['Parcel SX1000 0001', 'Parcel SX1000 0003'])
    expect($('input[name="subjectRefs"]:checked')).toHaveLength(0)
    expect(
      $('form *')
        .map((_i, el) =>
          $(el).is(
            'fieldset, [data-testid="requirement-consequence"], textarea'
          )
            ? ($(el).prop('tagName') ?? '')
            : null
        )
        .get()
    ).toEqual(['FIELDSET', 'P', 'TEXTAREA'])
  })

  test('asks which of the subjects GAS names', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: requirementItem({
          canRemove: true,
          canRemoveSome: true,
          subjectNoun: { one: 'action or item', other: 'actions or items' }
        })
      })
    )

    const { $ } = await kit.get(removeUrl)

    expect(textOf($, 'fieldset:has([name="subjectRefs"]) legend')).toBe(
      'Which actions or items do you want to remove it from?'
    )
  })

  test('asks nothing more when GAS says it cannot be removed from some', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({
        requirement: requirementItem({ canRemove: true })
      })
    )

    const { $ } = await kit.get(removeUrl)

    expect($('input[name="subjectRefs"]')).toHaveLength(0)
    expect($('input[name="scope"]')).toHaveLength(0)
    expect(textOf($, '.govuk-body')).toContain(
      'It will not be in the agreement. You can restore it until the agreement is offered.'
    )
  })

  test('removes it from the parcels ticked, saying where it still applies', async () => {
    vi.mocked(removeRequirement).mockResolvedValue({
      requirementId: 'requirement:2',
      removedRequirementId: 'requirement:9'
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
            removal: {
              actorName: 'Alex Example',
              at: '2026-12-06T10:00:00.000Z'
            }
          })
        ]
      })
    )

    const { location } = await kit.post(removeUrl, {
      revision: '2',
      scope: 'some',
      subjectRefs: 'action:3'
    })
    const { $ } = await kit.get(location ?? '')

    expect(removeRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:2',
      revision: 2,
      subjectRefs: ['action:3'],
      note: null
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 delivery window and minimum output removed from parcel SX1000 0003 It still applies to parcel SX1000 0001. Restore it'
    )
    expect($('[data-testid="requirement-banner"] a').attr('href')).toBe(
      `${requirementsUrl}/requirement%3A9`
    )
  })

  test('sends no parcels when none were ticked, and shows why GAS refused', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REMOVE_SUBJECTS',
        fieldErrors: [
          {
            field: 'subjectRefs',
            message: 'Select the parcels to remove it from'
          }
        ],
        page: requirementDetail({
          requirement: removable()
        })
      })
    )

    const { $, statusCode } = await kit.post(removeUrl, {
      revision: '2',
      scope: 'some'
    })

    expect(statusCode).toBe(422)
    expect(vi.mocked(removeRequirement).mock.calls[0]?.[0].subjectRefs).toEqual(
      []
    )
    expect(textOf($, '.govuk-error-summary__list')).toBe(
      'Select the parcels to remove it from'
    )
    expectSummaryLinksResolve($)
    expect(textOf($, '#subjectRefs-error')).toContain(
      'Select the parcels to remove it from'
    )
  })

  test('asks the operator to check a change saved meanwhile', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({
          requirement: requirementItem({
            revision: 3,
            canRemove: true,
            lastChange: {
              actorName: 'Sam Example',
              at: '2026-12-07T20:06:00.000Z'
            }
          })
        })
      })
    )

    const { $ } = await kit.post(removeUrl, { revision: '2', note: 'Why.' })

    expect(textOf($, '.govuk-error-summary__list')).toBe(
      'Sam Example changed this requirement at 8:06pm on 7 December 2026. Check it before you remove it.'
    )
    expectSummaryLinksResolve($)
    expect($('textarea[name="note"]').val()).toBe('Why.')
  })

  test('puts a reason that is too long on the reason', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_NOTE',
        fieldErrors: [
          {
            field: 'note',
            message: 'Reason must be 500 characters or fewer'
          }
        ],
        page: requirementDetail({
          requirement: removable()
        })
      })
    )

    const { $, statusCode } = await kit.post(removeUrl, {
      revision: '2',
      note: 'x'.repeat(501)
    })

    expect(statusCode).toBe(422)
    expectSummaryLinksResolve($)
  })

  test('remove shows the subjects and the reason together', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      allProblems([
        {
          field: 'subjectRefs',
          message: 'Select the parcels to remove it from'
        },
        {
          field: 'note',
          message: 'Reason must be 500 characters or fewer'
        }
      ])
    )

    const { $ } = await kit.post(removeUrl, { revision: '2', scope: 'some' })

    expect(summaryOf($)).toEqual([
      '#subjectRefs Select the parcels to remove it from',
      '#note Reason must be 500 characters or fewer'
    ])
    expectSummaryLinksResolve($)
  })
})

describe('when GAS cannot say what the operator’s roles are', () => {
  const rolesUnavailable = () =>
    gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })

  beforeEach(() => {
    vi.mocked(findRequirement).mockRejectedValue(rolesUnavailable())
    vi.mocked(removeRequirement).mockRejectedValue(rolesUnavailable())
  })

  test.each([
    ['GET', removeUrl, {}],
    ['POST', removeUrl, { revision: '2' }]
  ] as const)('%s %s says so', async (method, url, payload) => {
    const { $, statusCode } =
      method === 'GET' ? await kit.get(url) : await kit.post(url, payload)

    expect(statusCode).toBe(503)
    expect($('h1').text()).not.toBe('')
  })
})
