import { getGrantTypes } from '../repositories/grant-types.repository.ts'
import { getGrantNameUseCase } from './grant-name.use-case.ts'

vi.mock(import('../repositories/grant-types.repository.ts'))

describe('getGrantNameUseCase', () => {
  test('gives the name of the grant', async () => {
    vi.mocked(getGrantTypes).mockResolvedValue({
      grantTypes: [
        { code: 'other', name: 'Other' },
        { code: 'woodland', name: 'Woodland Management Plan' }
      ]
    })

    await expect(getGrantNameUseCase('woodland')).resolves.toBe(
      'Woodland Management Plan'
    )
  })

  test.each([
    [
      'the grant has no name',
      { grantTypes: [{ code: 'woodland', name: null }] }
    ],
    ['the grant is not listed', { grantTypes: [] }]
  ])('falls back to the code when %s', async (_case, view) => {
    vi.mocked(getGrantTypes).mockResolvedValue(view)

    await expect(getGrantNameUseCase('woodland')).resolves.toBe('woodland')
  })

  test('falls back to the code when GAS cannot be reached', async () => {
    vi.mocked(getGrantTypes).mockRejectedValue(new Error('GAS down'))

    await expect(getGrantNameUseCase('woodland')).resolves.toBe('woodland')
  })
})
