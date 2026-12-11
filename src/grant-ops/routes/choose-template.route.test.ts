import type { RouteKit } from '../requirement-route-test-kit.ts'
import {
  createRouteKit,
  expectSummaryLinksResolve,
  gasError,
  requirementsUrl,
  textOf
} from '../requirement-route-test-kit.ts'
import {
  findRequirement,
  findAddChoice
} from '../repositories/requirements.repository.ts'
import { addChoicePage, requirementDetail } from '../test-fixtures.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findRequirement: vi.fn(),
    findAddChoice: vi.fn()
  })
)

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

beforeEach(() => {
  kit.reset()
  vi.mocked(findRequirement).mockResolvedValue(requirementDetail())
  vi.mocked(findAddChoice).mockResolvedValue(addChoicePage())
})

afterAll(async () => {
  await kit.server.stop()
})

const addUrl = `${requirementsUrl}/add`

describe('choosing what to add', () => {
  test('asks which requirement to add, describing each', async () => {
    const { $ } = await kit.get(addUrl)

    expect(textOf($, 'h1 .govuk-caption-l')).toBe('Agreement requirements')
    expect(textOf($, 'h1')).toContain('Which requirement do you want to add?')
    expect(
      $('.govuk-radios__label')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual(['C20 ACT1 buffer strip', 'Additional special condition'])
    expect(
      $('.govuk-radios__hint')
        .map((_i, el) => $(el).text().trim())
        .get()
    ).toEqual([
      'Add this where a parcel needs an uncropped margin.',
      'Add this for a condition agreed during assessment.'
    ])
    expect($('[data-testid="requirement-cancel"]').attr('href')).toBe(
      requirementsUrl
    )
  })

  test('skips the choice when there is only one template', async () => {
    vi.mocked(findAddChoice).mockResolvedValue(
      addChoicePage({
        templates: addChoicePage().templates.slice(0, 1),
        skipChoice: true
      })
    )

    const { location } = await kit.get(addUrl)

    expect(location).toBe(`${addUrl}/ACT1_BUFFER`)
  })

  test('goes back to the overview when nothing can be added', async () => {
    vi.mocked(findAddChoice).mockResolvedValue(addChoicePage({ templates: [] }))

    const { location } = await kit.get(addUrl)

    expect(location).toBe(requirementsUrl)
  })

  test('goes back to the overview when the agreement keeps its requirements fixed', async () => {
    vi.mocked(findAddChoice).mockResolvedValue(
      addChoicePage({ editable: false })
    )

    const { location } = await kit.get(addUrl)

    expect(location).toBe(requirementsUrl)
  })

  test('refuses a view-only operator, as every change page does', async () => {
    vi.mocked(findAddChoice).mockResolvedValue(
      addChoicePage({ access: 'view-only', editable: false, templates: [] })
    )

    const { statusCode } = await kit.get(addUrl)

    expect(statusCode).toBe(403)
  })

  test('goes on to the chosen template without asking GAS', async () => {
    const { statusCode, location } = await kit.post(addUrl, {
      templateCode: 'ACT1_BUFFER'
    })

    expect(statusCode).toBe(303)
    expect(location).toBe(`${addUrl}/ACT1_BUFFER`)
    expect(findAddChoice).not.toHaveBeenCalled()
  })

  test('asks again when nothing was chosen', async () => {
    const { $, statusCode } = await kit.post(addUrl, {})

    expect(statusCode).toBe(422)
    expect(textOf($, '.govuk-error-summary__list')).toBe(
      'Select the requirement you want to add'
    )
    expectSummaryLinksResolve($)
  })
})

describe('when GAS cannot say what the operator’s roles are', () => {
  const rolesUnavailable = () =>
    gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })

  beforeEach(() => {
    vi.mocked(findAddChoice).mockRejectedValue(rolesUnavailable())
  })

  test.each([
    ['GET', addUrl, {}],
    ['POST', addUrl, {}]
  ] as const)('%s %s says so', async (method, url, payload) => {
    const { $, statusCode } =
      method === 'GET' ? await kit.get(url) : await kit.post(url, payload)

    expect(statusCode).toBe(503)
    expect($('h1').text()).not.toBe('')
  })
})
