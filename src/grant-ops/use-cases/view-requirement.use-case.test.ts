import { findRequirement } from '../repositories/requirements.repository.ts'
import { requirementDetail, requirementItem } from '../test-fixtures.ts'
import { viewRequirementUseCase } from './view-requirement.use-case.ts'
import { viewRemoveRequirementUseCase } from './view-remove-requirement.use-case.ts'
import { viewSplitRequirementUseCase } from './view-split-requirement.use-case.ts'

vi.mock(import('../repositories/requirements.repository.ts'))

const ref = {
  code: 'example-grant',
  clientRef: 'EGR-2026-00142',
  requirementId: 'requirement:2'
}

const rolesUnavailable = Object.assign(new Error('Response Error'), {
  output: { statusCode: 503 },
  data: { payload: { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' } }
})

const views = [
  ['split', viewSplitRequirementUseCase, 'canSplit'],
  ['remove', viewRemoveRequirementUseCase, 'canRemove']
] as const

describe('the requirement page', () => {
  test('shows any requirement to anyone who may see requirements', async () => {
    const page = requirementDetail({
      access: 'view-only',
      editable: false,
      requirement: requirementItem({ status: 'removed', canEdit: false })
    })
    vi.mocked(findRequirement).mockResolvedValue(page)

    await expect(viewRequirementUseCase(ref)).resolves.toEqual({
      kind: 'page',
      page
    })
    expect(findRequirement).toHaveBeenCalledWith(ref)
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(findRequirement).mockRejectedValue(rolesUnavailable)

    await expect(viewRequirementUseCase(ref)).resolves.toEqual({
      kind: 'roles-unavailable'
    })
  })
})

describe('the requirement change pages', () => {
  test.each(views)(
    'the %s page shows a requirement that allows it',
    async (_name, view, flag) => {
      const page = requirementDetail({
        requirement: requirementItem({ [flag]: true })
      })
      vi.mocked(findRequirement).mockResolvedValue(page)

      await expect(view(ref)).resolves.toEqual({ kind: 'page', page })
      expect(findRequirement).toHaveBeenCalledWith(ref)
    }
  )

  test.each(views)(
    'the %s page is unavailable for a requirement that does not allow it',
    async (_name, view, flag) => {
      vi.mocked(findRequirement).mockResolvedValue(
        requirementDetail({ requirement: requirementItem({ [flag]: false }) })
      )

      await expect(view(ref)).resolves.toEqual({ kind: 'unavailable' })
    }
  )

  test('a locked agreement sends the operator back to the overview', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ editable: false })
    )

    await expect(viewSplitRequirementUseCase(ref)).resolves.toEqual({
      kind: 'locked'
    })
  })

  test('view-only access is forbidden', async () => {
    vi.mocked(findRequirement).mockResolvedValue(
      requirementDetail({ access: 'view-only' })
    )

    await expect(viewSplitRequirementUseCase(ref)).rejects.toMatchObject({
      output: { statusCode: 403 }
    })
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(findRequirement).mockRejectedValue(rolesUnavailable)

    await expect(viewSplitRequirementUseCase(ref)).resolves.toEqual({
      kind: 'roles-unavailable'
    })
  })
})
