import { errorBodyOf } from '../../common/gas.ts'
import type { LegacyAgreementImportReport } from '../repositories/legacy-agreements.repository.ts'
import { importLegacyAgreements } from '../repositories/legacy-agreements.repository.ts'

export type LegacyAgreementImportResult =
  | { outcome: 'reported'; report: LegacyAgreementImportReport }
  | { outcome: 'failed'; message: string }

const messageOf = (error: unknown): string => {
  const body = errorBodyOf(error) as { message?: unknown } | undefined

  return typeof body?.message === 'string'
    ? body.message
    : 'GAS did not answer the import.'
}

/**
 * Asks GAS to import the grant's legacy Agreements. A report comes back
 * whether or not anything was written. Without one the outcome is unknown:
 * GAS may have written before it failed or the answer was lost.
 */
export const importLegacyAgreementsUseCase = async (
  code: string,
  actor?: string
): Promise<LegacyAgreementImportResult> => {
  try {
    return {
      outcome: 'reported',
      report: await importLegacyAgreements(code, actor)
    }
  } catch (error) {
    return { outcome: 'failed', message: messageOf(error) }
  }
}
