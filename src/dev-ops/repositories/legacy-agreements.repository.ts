import { postToGas } from '../../common/gas.ts'

/** Each Agreement as the legacy source and GAS hold it, for reconciliation. */
export interface LegacyAgreementSide {
  state: string
  versions: number
  claimId?: string
}

export interface LegacyAgreementOutcome {
  agreementNumber: string
  outcome: 'imported' | 'skipped' | 'failed' | 'conflict' | 'not imported'
  reason?: string
  source: LegacyAgreementSide
  gas: LegacyAgreementSide | null
}

export interface LegacyAgreementImportReport {
  code: string
  configVersion: string
  imported: number
  skipped: number
  failed: number
  agreements: LegacyAgreementOutcome[]
}

/** Five Agreements, each mapped and render-checked before one write. */
const importTimeoutMs = 60_000

/** Temporary FGP-1320: GAS imports the closed grant's legacy Agreements, all or none. */
export const importLegacyAgreements = async (
  code: string,
  actor?: string
): Promise<LegacyAgreementImportReport> =>
  postToGas<LegacyAgreementImportReport>(
    `/agreements/legacy/${encodeURIComponent(code)}/import`,
    { actor, timeoutMs: importTimeoutMs }
  )
