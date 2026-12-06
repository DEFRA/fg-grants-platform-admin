import type { RouteKit } from '../requirement-route-test-kit.ts'
import type { NotAddableTemplate } from '../repositories/requirements.repository.ts'
import {
  createRouteKit,
  expectSummaryLinksResolve,
  gasError,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  addRequirement,
  findAddTemplate,
  findRequirementsView
} from '../repositories/requirements.repository.ts'
import {
  bannerRequirement,
  bufferChoices,
  bufferPage,
  requirementsOverview,
  specialPage
} from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    addRequirement: vi.fn(),
    findAddTemplate: vi.fn(),
    findRequirementsView: vi.fn()
  })
)

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

beforeEach(() => {
  kit.reset()
  vi.mocked(findAddTemplate).mockImplementation(async ({ templateCode }) => {
    if (templateCode === 'ACT1_BUFFER') {
      return bufferPage()
    }

    if (templateCode === 'SPECIAL_CONDITION') {
      return specialPage()
    }

    if (templateCode === 'GONE') {
      throw notAddable(404, {
        title: 'ACT1 buffer strip',
        reason: 'all-subjects-covered',
        subjectNoun: parcels
      })
    }

    throw notAddable(404)
  })
  vi.mocked(findRequirementsView).mockResolvedValue(requirementsOverview())
})

afterAll(async () => {
  await kit.server.stop()
})

const addUrl = `${requirementsUrl}/add`

const parcels = { one: 'parcel', other: 'parcels' }

const notAddable = (statusCode: number, template?: NotAddableTemplate) =>
  gasError(statusCode, {
    errorCode: 'REQUIREMENT_TEMPLATE_NOT_ADDABLE',
    ...(template && { template })
  })

const bannerOf = async (location: string | undefined) => {
  const { $ } = await kit.get(location ?? '')

  return textOf($, '[data-testid="requirement-banner"]')
}

const summaryOf = ($: Awaited<ReturnType<RouteKit['get']>>['$']) =>
  $('.govuk-error-summary__list a')
    .map((_i, el) => `${$(el).attr('href')} ${$(el).text()}`)
    .get()

describe('add', () => {
  test('asks what the template applies to, with its wording and default values', async () => {
    const { $ } = await kit.get(`${addUrl}/ACT1_BUFFER`)

    expect(textOf($, '.govuk-caption-l')).toBe('Add a requirement')
    expect(textOf($, 'h1')).toBe('ACT1 buffer strip')
    expect(textOf($, 'fieldset:has([name="subjectRefs"]) legend')).toBe(
      'Which parcels does it apply to?'
    )
    expect($('input[name="subjectRefs"]:checked')).toHaveLength(0)
    expect($('input[name="p/number/marginWidth"]').val()).toBe('6')
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Not complete yet.'
    )
    expect($('[data-testid="requirements-back"]').attr('href')).toBe(addUrl)
    expect(
      $('.govuk-radios__hint, [data-testid="requirement-description"]')
    ).toHaveLength(0)
  })

  test('shows the wording GAS gives the default values', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(
      bufferPage({
        template: {
          ...bufferPage().template,
          text: 'Keep an uncropped margin of 6 metres, grazed by sheep.'
        }
      })
    )

    const { $ } = await kit.get(`${addUrl}/ACT1_BUFFER`)

    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Keep an uncropped margin of 6 metres, grazed by sheep.'
    )
  })

  test('ticks the only subject, and goes back to the overview when there was nothing to choose', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(
      bufferPage({
        offersChoice: false,
        template: {
          ...bufferPage().template,
          subjectChoices: bufferChoices.slice(0, 1)
        }
      })
    )

    const { $ } = await kit.get(`${addUrl}/ACT1_BUFFER`)

    expect($('input[name="subjectRefs"]:checked').val()).toBe('action:1')
    expect($('[data-testid="requirements-back"]').attr('href')).toBe(
      requirementsUrl
    )
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      requirementsUrl
    )
  })

  test('says an agreement-wide template applies to the whole agreement', async () => {
    const { $ } = await kit.get(`${addUrl}/SPECIAL_CONDITION`)

    expect(textOf($, '.govuk-summary-list')).toBe('Applies to Whole agreement')
    expect($('input[name="subjectRefs"]')).toHaveLength(0)
  })

  test('says on the overview when the template can no longer be added', async () => {
    const { location } = await kit.get(`${addUrl}/GONE`)

    expect(location).toBe(requirementsUrl)
    expect(await bannerOf(location)).toBe(
      'Important ACT1 buffer strip was not added It already applies to every parcel it can apply to.'
    )
  })

  test('says on the overview when a template GAS does not name can no longer be added', async () => {
    const { location } = await kit.get(`${addUrl}/UNKNOWN`)

    expect(location).toBe(requirementsUrl)
    expect(await bannerOf(location)).toBe(
      'Important The requirement was not added It can no longer be added to this agreement.'
    )
  })

  test('keeps one application’s banner off another open in the same session', async () => {
    const otherUrl = requirementsUrl.replace('EGR-2026-00142', 'EGR-2026-00999')
    const { location } = await kit.get(`${addUrl}/GONE`)

    expect(await bannerOf(otherUrl)).toBe('')
    expect(await bannerOf(location)).toBe(
      'Important ACT1 buffer strip was not added It already applies to every parcel it can apply to.'
    )
  })

  test('says what the added requirement applies to', async () => {
    vi.mocked(addRequirement).mockResolvedValue({
      requirementId: 'requirement:9'
    })
    vi.mocked(findRequirementsView).mockResolvedValue(
      requirementsOverview({
        requirements: [
          bannerRequirement({
            id: 'requirement:9',
            title: 'ACT1 buffer strip',
            subjectCount: 1,
            subjectsShort: 'ACT1 on parcel SX1000 0001'
          })
        ]
      })
    )

    const { location } = await kit.post(`${addUrl}/ACT1_BUFFER`, {
      subjectRefs: 'action:1',
      'p/number/marginWidth': '6',
      'p/multiselect/livestock': ['CATTLE', 'SHEEP']
    })
    const { $ } = await kit.get(location ?? '')

    expect(addRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      templateCode: 'ACT1_BUFFER',
      subjectRefs: ['action:1'],
      parameterValues: { marginWidth: 6, livestock: ['CATTLE', 'SHEEP'] },
      note: null
    })
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Success ACT1 buffer strip added It applies to ACT1 on parcel SX1000 0001. View ACT1 buffer strip'
    )
  })

  test('shows what GAS refused, keeping the ticks and values', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_SUBJECTS',
        fieldErrors: [
          {
            field: 'subjectRefs',
            message: 'Select the actions this requirement applies to'
          }
        ],
        page: bufferPage()
      })
    )

    const { $, statusCode } = await kit.post(`${addUrl}/ACT1_BUFFER`, {
      'p/number/marginWidth': '8'
    })

    expect(statusCode).toBe(422)
    expectSummaryLinksResolve($)
    expect($('input[name="p/number/marginWidth"]').val()).toBe('8')
    expect(textOf($, '[data-testid="requirement-preview"]')).toBe(
      'Not complete yet.'
    )
  })

  test.each<[string, NotAddableTemplate | undefined, string]>([
    [
      'someone else took the last of its parcels first',
      {
        title: 'ACT1 buffer strip',
        reason: 'all-subjects-covered',
        subjectNoun: parcels
      },
      'Important ACT1 buffer strip was not added It already applies to every parcel it can apply to.'
    ],
    [
      'someone else took the last of its trees first',
      {
        title: 'ACT1 buffer strip',
        reason: 'all-subjects-covered',
        subjectNoun: { one: 'tree', other: 'trees' }
      },
      'Important ACT1 buffer strip was not added It already applies to every tree it can apply to.'
    ],
    [
      'someone else added it to the whole agreement first',
      {
        title: 'ACT1 buffer strip',
        reason: 'already-included',
        subjectNoun: null
      },
      'Important ACT1 buffer strip was not added It is already in this agreement.'
    ],
    [
      'it does not apply to this agreement',
      {
        title: 'ACT1 buffer strip',
        reason: 'not-applicable',
        subjectNoun: null
      },
      'Important ACT1 buffer strip was not added It does not apply to this agreement.'
    ],
    [
      'GAS cannot name it',
      undefined,
      'Important The requirement was not added It can no longer be added to this agreement.'
    ]
  ])(
    'says on the overview, as an alert, when %s',
    async (_name, template, banner) => {
      vi.mocked(addRequirement).mockRejectedValue(notAddable(409, template))

      const { location } = await kit.post(`${addUrl}/ACT1_BUFFER`, {
        subjectRefs: 'action:3'
      })
      const { $ } = await kit.get(location ?? '')

      expect(location).toBe(requirementsUrl)
      expect(textOf($, '[data-testid="requirement-banner"]')).toBe(banner)
      expect($('[data-testid="requirement-banner"]').attr('role')).toBe('alert')
    }
  )

  test('says on the overview, as an alert, when GAS no longer knows the template', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_TEMPLATE',
        page: bufferPage()
      })
    )

    const { location } = await kit.post(`${addUrl}/ACT1_BUFFER`, {
      subjectRefs: 'action:3'
    })
    const { $ } = await kit.get(location ?? '')

    expect(location).toBe(requirementsUrl)
    expect(textOf($, '[data-testid="requirement-banner"]')).toBe(
      'Important The requirement was not added It can no longer be added to this agreement.'
    )
    expect($('[data-testid="requirement-banner"]').attr('role')).toBe('alert')
  })

  test('says the agreement was busy when GAS could not add it then', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'CONCURRENT_MODIFICATION' })
    )

    const { location } = await kit.post(`${addUrl}/ACT1_BUFFER`, {})

    expect(await bannerOf(location)).toBe(
      'Important Your requirement was not added Someone else was changing this agreement at the same time.'
    )
  })

  test('goes back to the overview, flashing nothing, when the agreement was locked meanwhile', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    const { location } = await kit.post(`${addUrl}/ACT1_BUFFER`, {})
    const { $ } = await kit.get(location ?? '')

    expect(location).toBe(requirementsUrl)
    expect($('[data-testid="requirement-banner"]')).toHaveLength(0)
  })

  test('goes back to the overview when the agreement was locked before the form opened', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(
      bufferPage({ editable: false })
    )

    const { location } = await kit.get(`${addUrl}/ACT1_BUFFER`)

    expect(location).toBe(requirementsUrl)
  })

  test('add shows the subjects, the values and the reason together', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_SUBJECTS',
        fieldErrors: [
          {
            field: 'subjectRefs',
            message: 'Select the actions this requirement applies to'
          },
          { field: 'marginWidth', message: 'Margin width must be 2 or more' },
          {
            field: 'note',
            message: 'Reason must be 500 characters or fewer'
          }
        ],
        page: bufferPage()
      })
    )

    const { $ } = await kit.post(`${addUrl}/ACT1_BUFFER`, {
      'p/number/marginWidth': '1'
    })

    expect(summaryOf($)).toEqual([
      '#subjectRefs Select the actions this requirement applies to',
      '#param-marginWidth Margin width must be 2 or more',
      '#note Reason must be 500 characters or fewer'
    ])
    expectSummaryLinksResolve($)
    expect(textOf($, '#param-marginWidth-error')).toContain('2 or more')
  })
})

describe('when GAS cannot say what the operator’s roles are', () => {
  const rolesUnavailable = () =>
    gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })

  beforeEach(() => {
    vi.mocked(findAddTemplate).mockRejectedValue(rolesUnavailable())
    vi.mocked(addRequirement).mockRejectedValue(rolesUnavailable())
  })

  test.each([
    ['GET', `${addUrl}/ACT1_BUFFER`, {}],
    ['POST', `${addUrl}/ACT1_BUFFER`, {}]
  ] as const)('%s %s says so', async (method, url, payload) => {
    const { $, statusCode } =
      method === 'GET' ? await kit.get(url) : await kit.post(url, payload)

    expect(statusCode).toBe(503)
    expect($('h1').text()).not.toBe('')
  })
})
