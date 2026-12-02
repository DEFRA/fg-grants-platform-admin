import type {
  LegacyAgreementOutcome,
  LegacyAgreementSide
} from '../repositories/legacy-agreements.repository.ts'
import type { LegacyAgreementImportResult } from '../use-cases/import-legacy-agreements.use-case.ts'
import { devOpsPath } from './bucket-nav.ts'

/** Temporary FGP-1320 page: FPTT is the one closed grant with legacy Agreements to import. */
export const legacyAgreementsCode = 'frps-private-beta'
export const legacyAgreementsPath = `${devOpsPath}/legacy-agreements`
export const legacyAgreementsImportPath = `${legacyAgreementsPath}/import`
export const legacyAgreementsResultKey = 'legacyAgreementsResult' as const

type Tone = 'success' | 'warning' | 'danger'

interface Alert {
  tone: Tone
  title: string
  text: string
}

const toneOf: Record<LegacyAgreementOutcome['outcome'], Tone> = {
  imported: 'success',
  skipped: 'success',
  'not imported': 'warning',
  failed: 'danger',
  conflict: 'danger'
}

const describeSide = (side: LegacyAgreementSide | null): string =>
  side
    ? `${side.state}, ${side.versions} version${side.versions === 1 ? '' : 's'}, claim ${side.claimId ?? 'none'}`
    : 'Not in GAS'

const matches = ({ source, gas }: LegacyAgreementOutcome): boolean =>
  gas !== null &&
  source.state === gas.state &&
  source.versions === gas.versions &&
  source.claimId === gas.claimId

const toRow = (agreement: LegacyAgreementOutcome) => ({
  agreementNumber: agreement.agreementNumber,
  outcome: { tone: toneOf[agreement.outcome], text: agreement.outcome },
  reason: agreement.reason,
  source: describeSide(agreement.source),
  gas: describeSide(agreement.gas),
  reconciled: matches(agreement)
})

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? '' : 's'}`

const inGasTitle = (count: number) =>
  count === 1
    ? 'The 1 Agreement is in GAS'
    : `All ${plural(count, 'Agreement')} are in GAS`

const toReportAlert = (
  result: Extract<LegacyAgreementImportResult, { outcome: 'reported' }>
): Alert => {
  const { imported, skipped, failed, agreements } = result.report
  const counts = `${imported} imported, ${skipped} already imported, ${failed} failed.`

  if (failed > 0) {
    return {
      tone: 'danger',
      title: 'Nothing was imported',
      text: `${counts} Fix the failed Agreements before running the import again.`
    }
  }

  if (agreements.length === 0) {
    return {
      tone: 'warning',
      title: 'The source has no Agreements',
      text: `${counts} Check the source before activating the grant.`
    }
  }

  return agreements.every(matches)
    ? {
        tone: 'success',
        title: inGasTitle(agreements.length),
        text: `${counts} Source and GAS match for every Agreement.`
      }
    : {
        tone: 'warning',
        title: 'Source and GAS do not match',
        text: `${counts} Check the rows that are not reconciled before activating the grant.`
      }
}

const toAlert = (result: LegacyAgreementImportResult): Alert =>
  result.outcome === 'failed'
    ? {
        tone: 'danger',
        title: 'No report from the import',
        text: `${result.message} It may have written before it stopped. Run it again to see what is in GAS: Agreements already imported are skipped.`
      }
    : toReportAlert(result)

export const toLegacyAgreementsPage = (
  result: LegacyAgreementImportResult | undefined
) => ({
  pageTitle: 'Legacy Agreements',
  code: legacyAgreementsCode,
  importAction: legacyAgreementsImportPath,
  alert: result && toAlert(result),
  configVersion:
    result?.outcome === 'reported' ? result.report.configVersion : undefined,
  rows:
    result?.outcome === 'reported' ? result.report.agreements.map(toRow) : []
})
