import { postToGas } from '../../common/gas.ts'
import { importLegacyAgreements } from './legacy-agreements.repository.ts'

vi.mock(import('../../common/gas.ts'))

describe('importLegacyAgreements', () => {
  test('asks GAS to import as the operator, with time to finish', async () => {
    vi.mocked(postToGas).mockResolvedValue({ imported: 5 })

    await expect(
      importLegacyAgreements('frps-private-beta', 'Ada')
    ).resolves.toEqual({ imported: 5 })
    expect(postToGas).toHaveBeenCalledWith(
      '/agreements/legacy/frps-private-beta/import',
      { actor: 'Ada', timeoutMs: 60_000 }
    )
  })
})
