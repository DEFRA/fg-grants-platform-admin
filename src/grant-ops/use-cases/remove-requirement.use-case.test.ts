import { removeRequirement } from '../repositories/requirements.repository.ts'
import { requirementDetail, requirementItem } from '../test-fixtures.ts'
import { removeRequirementUseCase } from './remove-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (importOriginal) => ({
    ...(await importOriginal()),
    removeRequirement: vi.fn()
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

const removal = { ...ref, revision: 2, subjectRefs: null, note: 'Not needed' }

describe('removeRequirementUseCase', () => {
  test('names the requirement it removed', async () => {
    vi.mocked(removeRequirement).mockResolvedValue(written)

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:2'
    })
    expect(removeRequirement).toHaveBeenCalledWith(removal)
  })

  test('names the requirement removed from some subjects and the one still covering the rest', async () => {
    vi.mocked(removeRequirement).mockResolvedValue({
      ...written,
      removedRequirementId: 'requirement:9'
    })
    const partial = { ...removal, subjectRefs: ['action:3'] }

    await expect(removeRequirementUseCase(partial)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:9',
      remainingRequirementId: 'requirement:2'
    })
    expect(removeRequirement).toHaveBeenCalledWith(partial)
  })

  test('a refusal of the reason comes back with the page to show the form on', async () => {
    const page = requirementDetail({
      requirement: requirementItem({ canRemove: true })
    })
    const fieldErrors = [{ field: 'note', message: 'Too long' }]
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_NOTE',
        fieldErrors,
        page
      })
    )

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({ statusCode: 422, fieldErrors, page })
    })
  })

  test('a refusal the form cannot answer goes back to the overview, naming why', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(409, {
        errorCode: 'MANDATORY_REQUIREMENT_NOT_REMOVABLE',
        page: requirementDetail()
      })
    )

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'unavailable',
      reason: 'gone'
    })
  })

  test('a refusal on a requirement that no longer allows the change goes back to the overview', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({
          requirement: requirementItem({ status: 'removed', canRemove: false })
        })
      })
    )

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'unavailable',
      reason: 'gone'
    })
  })

  test('a refusal once the agreement locked goes back to the overview', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({ editable: false })
      })
    )

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a locked agreement is locked', async () => {
    vi.mocked(removeRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    await expect(removeRequirementUseCase(removal)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a failure that is not a refusal is thrown on', async () => {
    const error = new Error('socket hang up')
    vi.mocked(removeRequirement).mockRejectedValue(error)

    await expect(removeRequirementUseCase(removal)).rejects.toBe(error)
  })
})
