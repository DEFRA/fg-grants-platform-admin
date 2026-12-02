import { errorBodyOf } from '../../common/gas.ts'
import type { LegacyAgreementImportReport } from '../repositories/legacy-agreements.repository.ts'
import { importLegacyAgreements } from '../repositories/legacy-agreements.repository.ts'

export type LegacyAgreementImportResult =
  | { outcome: 'reported'; report: LegacyAgreementImportReport }
  | { outcome: 'refused'; message: string }

const messageOf = (error: unknown): string => {
  const body = errorBodyOf(error) as { message?: unknown } | undefined

  return typeof body?.message === 'string'
    ? body.message
    : 'GAS did not answer the import. Nothing is known to have been written; run it again to see.'
}

/**
 * Asks GAS to import the grant's legacy Agreements. A report comes back
 * whether or not anything was written; a refusal means GAS stopped first.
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
    return { outcome: 'refused', message: messageOf(error) }
  }
}
