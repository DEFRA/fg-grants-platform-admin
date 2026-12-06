import { editRequirement } from '../repositories/requirements.repository.ts'
import { requirementDetail, requirementItem } from '../test-fixtures.ts'
import { submitRequirementUseCase } from './submit-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (importOriginal) => ({
    ...(await importOriginal()),
    editRequirement: vi.fn()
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

const edit = {
  ...ref,
  revision: 2,
  parameterValues: { minimumUnits: 40 },
  note: null
}

const save = edit

describe('submitRequirementUseCase', () => {
  test('names the requirement it saved', async () => {
    vi.mocked(editRequirement).mockResolvedValue({ ...written, changed: true })

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:2'
    })
    expect(editRequirement).toHaveBeenCalledWith(edit)
  })

  test('says when the save changed nothing', async () => {
    vi.mocked(editRequirement).mockResolvedValue({ ...written, changed: false })

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'unchanged'
    })
  })

  test('a refusal comes back with the page to show the form on', async () => {
    const page = requirementDetail()
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_PARAMETERS',
        fieldErrors: [{ field: 'minimumUnits', message: 'Too many' }],
        page
      })
    )

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({ statusCode: 422, page })
    })
  })

  test('a refusal on a requirement that no longer allows the change goes back to the overview', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({
          requirement: requirementItem({ status: 'removed', canEdit: false })
        })
      })
    )

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'unavailable',
      reason: 'gone'
    })
  })

  test('a refusal once the agreement locked goes back to the overview', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(412, {
        errorCode: 'REQUIREMENT_REVISION_CONFLICT',
        page: requirementDetail({ editable: false })
      })
    )

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a locked agreement is locked', async () => {
    vi.mocked(editRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    await expect(submitRequirementUseCase(save)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('a failure that is not a refusal is thrown on', async () => {
    const error = new Error('socket hang up')
    vi.mocked(editRequirement).mockRejectedValue(error)

    await expect(submitRequirementUseCase(save)).rejects.toBe(error)
  })
})
