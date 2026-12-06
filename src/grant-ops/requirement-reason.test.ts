import type { RouteKit } from './requirement-route-test-kit.ts'
import {
  createRouteKit,
  expectSummaryLinksResolve,
  gasError,
  requirementUrl,
  requirementsUrl,
  textOf
} from './requirement-route-test-kit.ts'
import type {
  ReasonField,
  RequirementDetail
} from './repositories/requirements.repository.ts'
import {
  findAddTemplate,
  findRequirement,
  findRequirementsView,
  restoreRequirement
} from './repositories/requirements.repository.ts'
import {
  bufferPage,
  defaultReason,
  mandatoryReason,
  removedSpecial,
  requirementDetail,
  requirementItem,
  requirementsOverview
} from './test-fixtures.ts'

vi.mock(
  import('./repositories/requirements.repository.ts'),
  async (original) => ({
    ...(await original()),
    findAddTemplate: vi.fn(),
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
  vi.mocked(findRequirementsView).mockResolvedValue(requirementsOverview())
})

afterAll(async () => {
  await kit.server.stop()
})

const removedUrl = `${requirementsUrl}/requirement:4`
const restoreUrl = `${removedUrl}/restore`

const detailWith = (
  reason: ReasonField | null,
  overrides: Partial<RequirementDetail> = {}
) =>
  requirementDetail({
    requirement: requirementItem({ canRemove: true }),
    reasons: { edit: reason, split: reason, remove: reason, restore: reason },
    ...overrides
  })

const removedWith = (reason: ReasonField | null) =>
  detailWith(reason, { requirement: removedSpecial })

const pages = [
  ['changing values', requirementUrl, detailWith],
  ['splitting', `${requirementUrl}/split`, detailWith],
  ['removing', `${requirementUrl}/remove`, detailWith],
  ['restoring', removedUrl, removedWith],
  ['adding', `${requirementsUrl}/add/ACT1_BUFFER`, null]
] as const

const showPage = (
  url: string,
  detail: ((reason: ReasonField | null) => RequirementDetail) | null,
  reason: ReasonField | null
) => {
  vi.mocked(findRequirement).mockResolvedValue(
    detail ? detail(reason) : requirementDetail()
  )
  vi.mocked(findAddTemplate).mockResolvedValue(bufferPage({ reason }))

  return kit.get(url)
}

describe.each(pages)('the reason box when %s', (_change, url, detail) => {
  test('shows the label and hint the grant configures', async () => {
    const { $ } = await showPage(url, detail, mandatoryReason)

    expect(textOf($, 'label[for="note"]')).toBe('Explain this change')
    expect(textOf($, '#note-hint')).toBe(
      'You must include an explanation for auditing purposes.'
    )
    expect($('[data-maxlength="500"]')).toHaveLength(1)
  })

  test('shows the default label, with no hint', async () => {
    const { $ } = await showPage(url, detail, defaultReason)

    expect(textOf($, 'label[for="note"]')).toBe('Reason for change (optional)')
    expect($('#note-hint')).toHaveLength(0)
  })

  test('is left out when the change asks for no reason', async () => {
    const { $ } = await showPage(url, detail, null)

    expect($('textarea[name="note"]')).toHaveLength(0)
  })
})

describe('restoring with a reason', () => {
  test('sends the reason typed', async () => {
    vi.mocked(restoreRequirement).mockResolvedValue({
      requirementId: 'requirement:4'
    })

    await kit.post(restoreUrl, { revision: '2', note: ' Agreed again. ' })

    expect(restoreRequirement).toHaveBeenCalledWith({
      code: 'example-grant',
      clientRef: 'EGR-2026-00142',
      requirementId: 'requirement:4',
      revision: 2,
      note: 'Agreed again.'
    })
  })

  test('shows the removed requirement again with a refused reason on the box', async () => {
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_NOTE',
        fieldErrors: [{ field: 'note', message: 'Enter a reason' }],
        page: removedWith(mandatoryReason)
      })
    )

    const { $, statusCode } = await kit.post(restoreUrl, {
      revision: '2',
      note: ' '
    })

    expect(statusCode).toBe(422)
    expect(textOf($, '.govuk-error-summary__title')).toBe('There is a problem')
    expect(textOf($, '.govuk-error-summary__list')).toBe('Enter a reason')
    expectSummaryLinksResolve($)
    expect(textOf($, '#note-error')).toContain('Enter a reason')
    expect($('textarea[name="note"]').val()).toBe(' ')
    expect($('[data-testid="requirement-restore"]')).toHaveLength(1)
    expect($('title').text().trim()).toMatch(/^Error: /)
  })

  test('keeps a reason that is too long as typed', async () => {
    const typed = 'x'.repeat(501)
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_NOTE',
        fieldErrors: [
          { field: 'note', message: 'Reason must be 500 characters or fewer' }
        ],
        page: removedWith(defaultReason)
      })
    )

    const { $ } = await kit.post(restoreUrl, { revision: '2', note: typed })

    expect(textOf($, '#note-error')).toContain(
      'Reason must be 500 characters or fewer'
    )
    expect($('textarea[name="note"]').val()).toBe(typed)
  })

  test('goes back to the overview when the requirement can no longer be restored', async () => {
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_NOTE',
        fieldErrors: [{ field: 'note', message: 'Enter a reason' }],
        page: detailWith(mandatoryReason, {
          requirement: { ...removedSpecial, canRestore: false }
        })
      })
    )

    const { statusCode, location } = await kit.post(restoreUrl, {
      revision: '2'
    })

    expect(statusCode).toBe(303)
    expect(location).toContain(requirementsUrl)
  })
})
