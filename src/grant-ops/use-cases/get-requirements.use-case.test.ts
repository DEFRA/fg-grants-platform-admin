import {
  findRequirementChanges,
  findRequirementsView
} from '../repositories/requirements.repository.ts'
import {
  requirementChangesPage,
  requirementsOverview
} from '../test-fixtures.ts'
import {
  getRequirementChangesUseCase,
  getRequirementsUseCase,
  toRolesUnavailable
} from './get-requirements.use-case.ts'

vi.mock(import('../repositories/requirements.repository.ts'))

const application = { code: 'example-grant', clientRef: 'EGR-2026-00142' }

const view = { grouping: 'subject', show: 'removed' } as const

const rolesUnavailable = Object.assign(new Error('Response Error'), {
  output: { statusCode: 503 },
  data: { payload: { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' } }
})

describe('getRequirementsUseCase', () => {
  test('gives the view GAS answered with', async () => {
    vi.mocked(findRequirementsView).mockResolvedValue(requirementsOverview())

    await expect(getRequirementsUseCase(application, view)).resolves.toEqual({
      kind: 'page',
      page: requirementsOverview()
    })
    expect(findRequirementsView).toHaveBeenCalledWith(application, view)
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(findRequirementsView).mockRejectedValue(rolesUnavailable)

    await expect(getRequirementsUseCase(application, view)).resolves.toEqual({
      kind: 'roles-unavailable'
    })
  })

  test('refuses as a missing role when GAS denies the operator requirements access', async () => {
    vi.mocked(findRequirementsView).mockRejectedValue(
      Object.assign(new Error('Response Error'), {
        output: { statusCode: 403 },
        data: { payload: { errorCode: 'REQUIREMENTS_ACCESS_DENIED' } }
      })
    )

    await expect(
      getRequirementsUseCase(application, view)
    ).rejects.toMatchObject({
      message: 'Insufficient scope',
      output: { statusCode: 403 }
    })
  })

  test('throws any other failure on', async () => {
    const error = new Error('socket hang up')
    vi.mocked(findRequirementsView).mockRejectedValue(error)

    await expect(getRequirementsUseCase(application, view)).rejects.toBe(error)
    expect(() => toRolesUnavailable(error)).toThrow(error)
  })
})

describe('getRequirementChangesUseCase', () => {
  test('gives the page of changes GAS answered with', async () => {
    vi.mocked(findRequirementChanges).mockResolvedValue(
      requirementChangesPage()
    )

    await expect(getRequirementChangesUseCase(application, 2)).resolves.toEqual(
      { kind: 'page', page: requirementChangesPage() }
    )
    expect(findRequirementChanges).toHaveBeenCalledWith(application, 2)
  })

  test('says a page past the last does not exist', async () => {
    vi.mocked(findRequirementChanges).mockRejectedValue(
      Object.assign(new Error('Response Error'), {
        output: { statusCode: 404 },
        data: { payload: { errorCode: 'REQUIREMENT_CHANGES_PAGE_NOT_FOUND' } }
      })
    )

    await expect(getRequirementChangesUseCase(application, 9)).resolves.toEqual(
      { kind: 'not-found' }
    )
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(findRequirementChanges).mockRejectedValue(rolesUnavailable)

    await expect(getRequirementChangesUseCase(application, 1)).resolves.toEqual(
      { kind: 'roles-unavailable' }
    )
  })
})
