import type { LegacyAgreementOutcome } from '../repositories/legacy-agreements.repository.ts'
import { toLegacyAgreementsPage } from './legacy-agreements-page.ts'

const matching: LegacyAgreementOutcome = {
  agreementNumber: 'FPTT1',
  outcome: 'skipped',
  source: { state: 'terminated', versions: 1, claimId: 'R1' },
  gas: { state: 'terminated', versions: 1, claimId: 'R1' }
}

const reported = (
  agreements: LegacyAgreementOutcome[],
  counts = { imported: 0, skipped: agreements.length, failed: 0 }
) =>
  toLegacyAgreementsPage({
    outcome: 'reported',
    report: {
      code: 'frps-private-beta',
      configVersion: '1.0.0',
      ...counts,
      agreements
    }
  })

describe('toLegacyAgreementsPage', () => {
  test('has no alert or rows before an import', () => {
    expect(toLegacyAgreementsPage(undefined)).toMatchObject({
      alert: undefined,
      rows: []
    })
  })

  test('confirms when every Agreement reconciles', () => {
    const page = reported([matching])

    expect(page.alert).toEqual({
      tone: 'success',
      title: 'All 1 Agreement are in GAS',
      text: '0 imported, 1 already imported, 0 failed. Source and GAS match for every Agreement.'
    })
    expect(page.rows[0]).toMatchObject({
      outcome: { tone: 'success', text: 'skipped' },
      source: 'terminated, 1 version, claim R1',
      reconciled: true
    })
  })

  test('warns when source and GAS differ', () => {
    const page = reported([
      { ...matching, gas: { state: 'accepted', versions: 1, claimId: 'R1' } }
    ])

    expect(page.alert?.tone).toBe('warning')
    expect(page.rows[0].reconciled).toBe(false)
  })

  test('says nothing was imported when any Agreement failed', () => {
    const page = reported(
      [
        { ...matching, outcome: 'not imported', gas: null },
        {
          ...matching,
          agreementNumber: 'FPTT2',
          outcome: 'conflict',
          reason: 'a different Agreement with this number is already in GAS'
        }
      ],
      { imported: 0, skipped: 0, failed: 1 }
    )

    expect(page.alert).toMatchObject({
      tone: 'danger',
      title: 'Nothing was imported'
    })
    expect(
      page.rows.map(({ outcome, gas, reason }) => ({ outcome, gas, reason }))
    ).toEqual([
      {
        outcome: { tone: 'warning', text: 'not imported' },
        gas: 'Not in GAS',
        reason: undefined
      },
      {
        outcome: { tone: 'danger', text: 'conflict' },
        gas: 'terminated, 1 version, claim R1',
        reason: 'a different Agreement with this number is already in GAS'
      }
    ])
  })

  test('shows a refusal', () => {
    expect(
      toLegacyAgreementsPage({ outcome: 'refused', message: 'No source' }).alert
    ).toEqual({
      tone: 'danger',
      title: 'The import did not run',
      text: 'No source'
    })
  })
})
