import { restoreRequirement } from '../repositories/requirements.repository.ts'
import { requirementDetail } from '../test-fixtures.ts'
import { restoreRequirementUseCase } from './restore-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (importOriginal) => ({
    ...(await importOriginal()),
    restoreRequirement: vi.fn()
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

const restoration = { ...ref, revision: 3, note: null }

describe('restoreRequirementUseCase', () => {
  test('names the requirement it restored', async () => {
    vi.mocked(restoreRequirement).mockResolvedValue(written)

    await expect(restoreRequirementUseCase(restoration)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:2'
    })
    expect(restoreRequirement).toHaveBeenCalledWith(restoration)
  })

  test('a refusal comes back with the page', async () => {
    const page = requirementDetail()
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(412, { errorCode: 'REQUIREMENT_REVISION_CONFLICT', page })
    )

    await expect(restoreRequirementUseCase(restoration)).resolves.toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({ statusCode: 412, page })
    })
  })

  test('a locked agreement is locked', async () => {
    vi.mocked(restoreRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    await expect(restoreRequirementUseCase(restoration)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a failure that is not a refusal is thrown on', async () => {
    const error = new Error('socket hang up')
    vi.mocked(restoreRequirement).mockRejectedValue(error)

    await expect(restoreRequirementUseCase(restoration)).rejects.toBe(error)
  })
})
