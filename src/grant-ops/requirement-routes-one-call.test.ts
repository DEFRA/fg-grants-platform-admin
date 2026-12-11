import type { RouteKit } from './requirement-route-test-kit.ts'
import {
  createRouteKit,
  gasError,
  requirementUrl,
  requirementsUrl
} from './requirement-route-test-kit.ts'
import {
  deleteFromGas,
  getFromGas,
  postToGas,
  putToGas
} from '../common/gas.ts'
import {
  addChoicePage,
  bufferPage,
  removedSpecial,
  requirementChangesPage,
  requirementDetail,
  requirementItem,
  requirementsOverview
} from './test-fixtures.ts'
import {
  requirementsViews,
  toViewPath
} from './view-models/requirements-view.view-model.ts'

vi.mock(import('../common/gas.ts'), async (original) => ({
  ...(await original()),
  getFromGas: vi.fn(),
  postToGas: vi.fn(),
  putToGas: vi.fn(),
  deleteFromGas: vi.fn()
}))

let kit: RouteKit

beforeAll(async () => {
  kit = await createRouteKit()
})

const written = {
  requirementId: 'requirement:2',
  changed: true
}

beforeEach(() => {
  kit.reset()
  vi.mocked(getFromGas).mockImplementation(async (path: string) => {
    if (path.endsWith('/add')) {
      return addChoicePage()
    }

    if (path.includes('/add/')) {
      return bufferPage()
    }

    if (/\/requirements(\/views\/\w+\/\w+)?$/.test(path)) {
      return requirementsOverview()
    }

    return /\/changes\/\d+$/.test(path)
      ? requirementChangesPage({ count: 51, page: 2, pageCount: 2 })
      : requirementDetail({ requirement: requirementItem({ canRemove: true }) })
  })
  vi.mocked(postToGas).mockResolvedValue({
    ...written,
    splitRequirementId: 'requirement:9'
  })
  vi.mocked(putToGas).mockResolvedValue(written)
  vi.mocked(deleteFromGas).mockResolvedValue(written)
})

afterAll(async () => {
  await kit.server.stop()
})

const calls = () =>
  [getFromGas, postToGas, putToGas, deleteFromGas].reduce(
    (total, call) => total + vi.mocked(call).mock.calls.length,
    0
  )

const values = {
  revision: '2',
  'p/dayMonth/windowStart-day': '1',
  'p/dayMonth/windowStart-month': '3',
  'p/dayMonth/windowEnd-day': '31',
  'p/dayMonth/windowEnd-month': '5',
  'p/number/minimumUnits': '30'
}

const gets = [
  ...requirementsViews.map((view) => `${requirementsUrl}${toViewPath(view)}`),
  `${requirementsUrl}/changes`,
  `${requirementsUrl}/changes/2`,
  requirementUrl,
  `${requirementUrl}/split`,
  `${requirementUrl}/remove`,
  `${requirementsUrl}/add`,
  `${requirementsUrl}/add/ACT1_BUFFER`
]

const posts: Array<[string, Record<string, string | string[]>]> = [
  [requirementUrl, values],
  [`${requirementUrl}/split`, { ...values, subjectRefs: 'action:3' }],
  [`${requirementUrl}/remove`, { revision: '2' }],
  [`${requirementsUrl}/requirement:4/restore`, { revision: '2' }],
  [`${requirementsUrl}/add`, { templateCode: 'ACT1_BUFFER' }],
  [`${requirementsUrl}/add`, {}],
  [`${requirementsUrl}/add/ACT1_BUFFER`, { subjectRefs: 'action:1' }]
]

describe('every requirements route asks GAS at most once', () => {
  test.each(gets)('GET %s', async (url) => {
    const { statusCode } = await kit.get(url)

    expect(statusCode).toBe(200)
    expect(calls()).toBe(1)
  })

  test.each(posts)('POST %s', async (url, payload) => {
    const { statusCode } = await kit.post(url, payload)

    expect(statusCode).toBeLessThan(500)
    expect(calls()).toBeLessThanOrEqual(1)
  })

  test.each(posts)(
    'POST %s refused with the page to show asks once',
    async (url, payload) => {
      const page = url.includes('/add')
        ? bufferPage()
        : requirementDetail({
            requirement: requirementItem({ canRemove: true })
          })
      const refusal = gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_PARAMETERS',
        fieldErrors: [
          { field: 'minimumUnits', message: 'Enter minimum output' }
        ],
        page
      })
      vi.mocked(postToGas).mockRejectedValue(refusal)
      vi.mocked(putToGas).mockRejectedValue(refusal)

      const { statusCode } = await kit.post(url, payload)

      expect(statusCode).toBeLessThan(500)
      expect(calls()).toBeLessThanOrEqual(1)
    }
  )

  test.each(posts)(
    'POST %s refused with no page asks once',
    async (url, payload) => {
      const refusal = gasError(409, { errorCode: 'REQUIREMENT_NOT_REMOVED' })
      vi.mocked(postToGas).mockRejectedValue(refusal)
      vi.mocked(putToGas).mockRejectedValue(refusal)

      const { statusCode } = await kit.post(url, payload)

      expect(statusCode).toBeLessThan(500)
      expect(calls()).toBeLessThanOrEqual(1)
    }
  )

  test('a removed requirement’s page asks once', async () => {
    vi.mocked(getFromGas).mockResolvedValue(
      requirementDetail({ requirement: removedSpecial })
    )

    await kit.get(`${requirementsUrl}/requirement:4`)

    expect(calls()).toBe(1)
  })
})
