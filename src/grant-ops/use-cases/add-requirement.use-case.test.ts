import { addRequirement } from '../repositories/requirements.repository.ts'
import { bufferPage } from '../test-fixtures.ts'
import { addRequirementUseCase } from './add-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (importOriginal) => ({
    ...(await importOriginal()),
    addRequirement: vi.fn()
  })
)

const gasError = (statusCode: number, payload: object) =>
  Object.assign(new Error('Response Error'), {
    output: { statusCode },
    data: { payload }
  })

const addition = {
  code: 'example-grant',
  clientRef: 'EGR-2026-00142',
  templateCode: 'ACT1_BUFFER',
  subjectRefs: ['action:1'],
  parameterValues: { marginWidth: 6 },
  note: null
}

describe('addRequirementUseCase', () => {
  test('names the requirement it added', async () => {
    vi.mocked(addRequirement).mockResolvedValue({
      requirementId: 'requirement:9'
    })

    await expect(addRequirementUseCase(addition)).resolves.toEqual({
      kind: 'saved',
      requirementId: 'requirement:9'
    })
    expect(addRequirement).toHaveBeenCalledWith(addition)
  })

  test('a refusal comes back with the add form page', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(422, {
        errorCode: 'INVALID_REQUIREMENT_PARAMETERS',
        fieldErrors: [{ field: 'marginWidth', message: 'Too narrow' }],
        page: bufferPage()
      })
    )

    await expect(addRequirementUseCase(addition)).resolves.toEqual({
      kind: 'refused',
      refusal: expect.objectContaining({
        statusCode: 422,
        fieldErrors: [{ field: 'marginWidth', message: 'Too narrow' }],
        page: bufferPage()
      })
    })
  })

  test('a template that can no longer be added is unavailable, naming why', async () => {
    const template = {
      title: 'ACT1 buffer strip',
      reason: 'all-subjects-covered',
      subjectNoun: { one: 'parcel', other: 'parcels' }
    }
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'REQUIREMENT_TEMPLATE_NOT_ADDABLE', template })
    )

    await expect(addRequirementUseCase(addition)).resolves.toEqual({
      kind: 'unavailable',
      reason: 'gone',
      template
    })
  })

  test('a locked agreement is locked', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(409, { errorCode: 'AGREEMENT_NOT_EDITABLE' })
    )

    await expect(addRequirementUseCase(addition)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(addRequirement).mockRejectedValue(
      gasError(503, { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' })
    )

    await expect(addRequirementUseCase(addition)).resolves.toEqual({
      kind: 'roles-unavailable'
    })
  })
})
