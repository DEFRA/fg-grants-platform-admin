import { findAddTemplate } from '../repositories/requirements.repository.ts'
import { bufferPage } from '../test-fixtures.ts'
import { viewAddRequirementUseCase } from './view-add-requirement.use-case.ts'

vi.mock(
  import('../repositories/requirements.repository.ts'),
  async (original) => ({ ...(await original()), findAddTemplate: vi.fn() })
)

const application = { code: 'example-grant', clientRef: 'EGR-2026-00142' }

const rolesUnavailable = Object.assign(new Error('Response Error'), {
  output: { statusCode: 503 },
  data: { payload: { errorCode: 'CASEWORKING_ROLES_UNAVAILABLE' } }
})

describe('viewAddRequirementUseCase', () => {
  test('gives the add form GAS answered with', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(bufferPage())

    await expect(
      viewAddRequirementUseCase({ ...application, templateCode: 'ACT1_BUFFER' })
    ).resolves.toEqual({ kind: 'page', page: bufferPage() })
    expect(findAddTemplate).toHaveBeenCalledWith({
      ...application,
      templateCode: 'ACT1_BUFFER'
    })
  })

  const template = {
    title: 'ACT1 buffer strip',
    reason: 'all-subjects-covered',
    subjectNoun: { one: 'parcel', other: 'parcels' }
  }

  test.each([
    ['naming it', { template }, template],
    ['unnamed', {}, null]
  ])(
    'a template GAS says cannot be added is not addable, %s',
    async (_name, named, expected) => {
      vi.mocked(findAddTemplate).mockRejectedValue(
        Object.assign(new Error('Response Error'), {
          output: { statusCode: 404 },
          data: {
            payload: {
              errorCode: 'REQUIREMENT_TEMPLATE_NOT_ADDABLE',
              ...named
            }
          }
        })
      )

      await expect(
        viewAddRequirementUseCase({ ...application, templateCode: 'GONE' })
      ).resolves.toEqual({ kind: 'not-addable', template: expected })
    }
  )

  test('a locked agreement sends the operator back to the overview', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(
      bufferPage({ editable: false })
    )

    await expect(
      viewAddRequirementUseCase({ ...application, templateCode: 'ACT1_BUFFER' })
    ).resolves.toEqual({ kind: 'locked' })
  })

  test('view-only access is forbidden', async () => {
    vi.mocked(findAddTemplate).mockResolvedValue(
      bufferPage({ access: 'view-only' })
    )

    await expect(
      viewAddRequirementUseCase({ ...application, templateCode: 'ACT1_BUFFER' })
    ).rejects.toMatchObject({ output: { statusCode: 403 } })
  })

  test('says when GAS could not read the operator roles', async () => {
    vi.mocked(findAddTemplate).mockRejectedValue(rolesUnavailable)

    await expect(
      viewAddRequirementUseCase({ ...application, templateCode: 'ACT1_BUFFER' })
    ).resolves.toEqual({ kind: 'roles-unavailable' })
  })
})
