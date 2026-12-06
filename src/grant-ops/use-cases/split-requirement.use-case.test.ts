import { splitRequirement } from '../repositories/requirements.repository.ts'
import { requirementDetail, requirementItem } from '../test-fixtures.ts'
import { splitRequirementUseCase } from './split-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (importOriginal) => ({
    ...(await importOriginal()),
    splitRequirement: vi.fn()
  })
)

const ref = {
  code: 'example-grant',
  clientRef: 'EGR-2026-00142',
  requirementId: 'requirement:2'
}

const gasError = (statusCode: number, payload: object) =>
  Object.assign(new Error('Response Error'), {
    output: { statusCode },
    data: { payload }
  })

const written = {
  requirementId: 'requirement:2'
}

const split = {
  ...ref,
  revision: 2,
  subjectRefs: ['action:3'],
  parameterValues: { minimumUnits: 30 },
  note: null
}

describe('splitRequirementUseCase', () => {
  test('names the requirement it split from and the one it made', async () => {
    vi.mocked(splitRequirement).mockResolvedValue({
      ...written,
      splitRequirementId: 'requirement:5'
    })

    await expect(splitRequirementUseCase(split)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:2',
      splitRequirementId: 'requirement:5'
    })
    expect(splitRequirement).toHaveBeenCalledWith(split)
  })

  test('a refusal comes back with the page to show the form on', async () => {
    const page = requirementDetail()
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_SPLIT_SUBJECTS',
        fieldErrors: [{ field: 'subjectRefs', message: 'Select' }],
        page
      })
    )

    await expect(splitRequirementUseCase(split)).resolves.toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({ statusCode: 422, page })
    })
  })

  test('a refusal on a requirement that no longer allows the change goes back to the overview', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({
          requirement: requirementItem({ status: 'removed', canSplit: false })
        })
      })
    )

    await expect(splitRequirementUseCase(split)).resolves.toEqual({
      kind: 'unavailable',
      reason: 'gone'
    })
  })

  test('a refusal once the agreement locked goes back to the overview', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({ editable: false })
      })
    )

    await expect(splitRequirementUseCase(split)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a locked agreement is locked', async () => {
    vi.mocked(splitRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    await expect(splitRequirementUseCase(split)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a failure that is not a refusal is thrown on', async () => {
    const error = new Error('socket hang up')
    vi.mocked(splitRequirement).mockRejectedValue(error)

    await expect(splitRequirementUseCase(split)).rejects.toBe(error)
  })
})
