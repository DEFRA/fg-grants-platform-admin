import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  gasError,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  findRequirement,
  findRequirementsView,
  restoreRequirement
} from '../repositories/requirements.repository.ts'
import {
  bannerRequirement,
  removedBanner,
  removedSpecial,
  requirementDetail,
  requirementsOverview
} from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirement: vi.fn(),
    findRequirementsView: vi.fn(),
    restoreRequirement: vi.fn()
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

describe('restoring a removed requirement', () => {
  test('opening the restore address goes to the requirement', async () => {
    const { statusCode, location } = await kit.get(
      `${requirementsUrl}/requirement:4/restore`
    )

    expect(statusCode).toBe(303)
    expect(location).toBe(`${requirementsUrl}/requirement%3A4`)
    expect(restoreRequirement).not.toHaveBeenCalled()
  })

  test('opening the restore address of an unknown requirement is not found', async () => {
    const { statusCode } = await kit.get(
      `${requirementsUrl}/requirement:0/restore`
    )

    expect(statusCode).toBe(404)
  })

  test('goes back to the overview saying what it applies to again', async () => {
    vi.mocked(restoreRequirement).mockResolvedValue({
      requirementId: 'requirement:4'
    })
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [{ ...removedBanner, removal: null }]
      })
    )

    const { location } = await kit.post(
      `${requirementsUrl}/requirement:4/restore`,
      { revision: '2' }
    )
    const { $ } = await kit.get(location ?? '')

    expect(restoreRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:4',
      revision: 2,
      note: null
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success Additional special condition restored It applies to the whole agreement again. View Additional special condition'
    )
  })

  test('says which parcels a requirement removed from some of them is back for', async () => {
    vi.mocked(restoreRequirement).mockResolvedValue({
      requirementId: 'requirement:9'
    })
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [
          bannerRequirement({
            id: 'requirement:9',
            subjectCount: 1,
            subjectsShort: 'ACT1 on parcel SX1000 0003',
            subjectPlaces: 'parcel SX1000 0003',
            latestRestoral: {
              actorName: 'Sam Example',
              at: '2026-12-07T10:00:00.000Z',
              partial: true
            }
          })
        ]
      })
    )

    const { location } = await kit.post(
      `${requirementsUrl}/requirement:9/restore`,
      { revision: '2' }
    )
    const { $ } = await kit.get(location ?? '')

    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 delivery window and minimum output restored for parcel SX1000 0003 It is now a separate requirement for parcel SX1000 0003, with the same values as before. View it'
    )
  })

  test('says it was not restored when someone changed it first', async () => {
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({ requirement: removedSpecial })
      })
    )
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({ requirements: [removedBanner] })
    )

    const { location } = await kit.post(
      `${requirementsUrl}/requirement:4/restore`,
      { revision: '2' }
    )
    const { $ } = await kit.get(location ?? '')

    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Important Your change to Additional special condition was not saved Alex Example changed this requirement at 2:22pm on 4 December 2026. View Additional special condition'
    )
  })

  const newRequirementHref = `${requirementsUrl}/requirement%3A12`
  const nineHref = `${requirementsUrl}/requirement%3A9`

  test.each([
    [
      'its template was added again for its parcels',
      'REQUIREMENT_ALREADY_COVERED',
      bannerRequirement({
        id: 'requirement:9',
        addedAgain: {
          requirementId: 'requirement:12',
          subjectPlaces: 'parcel SX1000 0003'
        }
      }),
      'Important ACT1 delivery window and minimum output was not restored It has been added again for parcel SX1000 0003, so restoring it would duplicate it. View the new requirement',
      newRequirementHref
    ],
    [
      'its template was added again agreement-wide',
      'REQUIREMENT_ALREADY_COVERED',
      {
        ...removedBanner,
        id: 'requirement:9',
        addedAgain: {
          requirementId: 'requirement:12',
          subjectPlaces: 'the whole agreement'
        }
      },
      'Important Additional special condition was not restored It has been added again for the whole agreement, so restoring it would duplicate it. View the new requirement',
      newRequirementHref
    ],
    [
      'someone restored it first',
      'REQUIREMENT_NOT_REMOVED',
      bannerRequirement({
        id: 'requirement:9',
        latestRestoral: {
          actorName: 'Sam Example',
          at: '2026-12-07T20:06:00.000Z',
          partial: false
        }
      }),
      'Important ACT1 delivery window and minimum output was not restored Sam Example restored it at 8:06pm on 7 December 2026. View ACT1 delivery window and minimum output',
      nineHref
    ],
    [
      'the agreement was changing under it',
      'CONCURRENT_MODIFICATION',
      { ...removedBanner, id: 'requirement:9' },
      'Important Your change to Additional special condition was not saved Someone else was changing this agreement at the same time. View Additional special condition',
      nineHref
    ],
    [
      'the agreement left draft under it',
      'AGREEMENT_NOT_EDITABLE',
      { ...removedBanner, id: 'requirement:9' },
      'Important Your change to Additional special condition was not saved This requirement can no longer be changed. View Additional special condition',
      nineHref
    ],
    [
      'the change no longer applies',
      'REQUIREMENT_ALREADY_REMOVED',
      { ...removedBanner, id: 'requirement:9' },
      'Important Your change to Additional special condition was not saved This requirement can no longer be changed. View Additional special condition',
      nineHref
    ]
  ])(
    'says why it was not restored when %s',
    async (_why, errorCode, requirement, banner, href) => {
      vi.mocked(restoreRequirement).mockRejectedValue(
        gasError(409, { errorCode })
      )
      vi.mocked(findRequirementsView).mockResolvedValue(
        requirementsOverview({ requirements: [requirement] })
      )

      const { location } = await kit.post(
        `${requirementsUrl}/requirement:9/restore`,
        { revision: '2' }
      )
      const { $ } = await kit.get(location ?? '')

      expect(textOf($, '[data-testid="requirement-banner"]')).toBe(banner)
      expect($('[data-testid="requirement-banner"] a').attr('href')).toBe(href)
    }
  )
})
