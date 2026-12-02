import { importLegacyAgreements } from '../repositories/legacy-agreements.repository.ts'
import { importLegacyAgreementsUseCase } from './import-legacy-agreements.use-case.ts'

vi.mock(import('../repositories/legacy-agreements.repository.ts'))

const report = {
  code: 'frps-private-beta',
  configVersion: '1.0.0',
  imported: 0,
  skipped: 0,
  failed: 0,
  agreements: []
}

describe('importLegacyAgreementsUseCase', () => {
  test('returns the report GAS answers with', async () => {
    vi.mocked(importLegacyAgreements).mockResolvedValue(report)

    await expect(
      importLegacyAgreementsUseCase('frps-private-beta', 'Ada')
    ).resolves.toEqual({ outcome: 'reported', report })
    expect(importLegacyAgreements).toHaveBeenCalledWith(
      'frps-private-beta',
      'Ada'
    )
  })

  test("returns GAS's reason when it refuses", async () => {
    vi.mocked(importLegacyAgreements).mockRejectedValue(
      Object.assign(new Error('Response Error: 502'), {
        data: { payload: { message: 'Legacy agreements source failed' } }
      })
    )

    await expect(
      importLegacyAgreementsUseCase('frps-private-beta')
    ).resolves.toEqual({
      outcome: 'refused',
      message: 'Legacy agreements source failed'
    })
  })

  test('says what is known when GAS does not answer', async () => {
    vi.mocked(importLegacyAgreements).mockRejectedValue(new Error('timeout'))

    const result = await importLegacyAgreementsUseCase('frps-private-beta')

    expect(result).toEqual({
      outcome: 'refused',
      message:
        'GAS did not answer the import. Nothing is known to have been written; run it again to see.'
    })
  })
})
