import { load } from 'cheerio'
import type { Server } from '@hapi/hapi'

import { statusCodes } from '../../common/status-codes.ts'
import { createServer } from '../../server/index.ts'
import { devOps } from '../index.ts'
import type { LegacyAgreementImportReport } from '../repositories/legacy-agreements.repository.ts'
import { importLegacyAgreementsUseCase } from '../use-cases/import-legacy-agreements.use-case.ts'

vi.mock(import('../use-cases/shell-catalogue.ts'))
vi.mock(import('../use-cases/import-legacy-agreements.use-case.ts'))

const operator = {
  user: { name: 'Ada Lovelace' },
  scope: ['FCP.GrantOperationsAdmin']
}

const page = '/dev-ops/legacy-agreements'
const action = `${page}/import`

const report: LegacyAgreementImportReport = {
  code: 'frps-private-beta',
  configVersion: '1.0.0',
  imported: 1,
  skipped: 0,
  failed: 0,
  agreements: [
    {
      agreementNumber: 'FPTT123456789',
      outcome: 'imported',
      source: { state: 'accepted', versions: 2, claimId: 'R00000007' },
      gas: { state: 'accepted', versions: 2, claimId: 'R00000007' }
    }
  ]
}

const flatten = (text: string) => text.replace(/\s+/g, ' ').trim()

let server: Server

beforeAll(async () => {
  server = await createServer()
  await server.register([devOps])
  await server.initialize()
})

afterAll(async () => {
  await server.stop()
})

const view = async (cookie?: string) => {
  const response = await server.inject({
    method: 'GET',
    url: page,
    auth: { strategy: 'session', credentials: operator },
    headers: cookie ? { cookie } : {}
  })
  const $ = load(response.result as unknown as string)

  return {
    statusCode: response.statusCode,
    alert: flatten($('[data-testid="legacy-agreements-alert"]').text()),
    form: $('[data-testid="legacy-agreements-form"]').attr('action'),
    rows: $('[data-testid="legacy-agreements-row"]')
      .toArray()
      .map((row) =>
        $(row)
          .find('td')
          .toArray()
          .map((cell) => flatten($(cell).text()))
      )
  }
}

const runImport = async () => {
  const written = await server.inject({
    method: 'POST',
    url: action,
    auth: { strategy: 'session', credentials: operator },
    headers: { 'sec-fetch-site': 'same-origin' }
  })
  const cookie = (written.headers['set-cookie'] as string[])[0].split(';')[0]

  return { written, page: await view(cookie) }
}

describe('legacy Agreements page', () => {
  test('offers the import with no report', async () => {
    const result = await view()

    expect(result.statusCode).toBe(statusCodes.ok)
    expect(result.form).toBe(action)
    expect(result.alert).toBe('')
    expect(result.rows).toEqual([])
  })

  test('forbids a user without the operations admin role', async () => {
    const { statusCode } = await server.inject({
      method: 'POST',
      url: action,
      auth: {
        strategy: 'session',
        credentials: { ...operator, scope: ['FCP.GrantApplicationsAdmin'] }
      },
      headers: { 'sec-fetch-site': 'same-origin' }
    })

    expect(statusCode).toBe(statusCodes.forbidden)
    expect(importLegacyAgreementsUseCase).not.toHaveBeenCalled()
  })

  test('imports as the operator and shows the reconciled report once', async () => {
    vi.mocked(importLegacyAgreementsUseCase).mockResolvedValue({
      outcome: 'reported',
      report
    })

    const { written, page: shown } = await runImport()

    expect(written.statusCode).toBe(303)
    expect(written.headers.location).toBe(page)
    expect(importLegacyAgreementsUseCase).toHaveBeenCalledWith(
      'frps-private-beta',
      'Ada Lovelace'
    )
    expect(shown.alert).toContain('The 1 Agreement is in GAS')
    expect(shown.rows).toEqual([
      [
        'FPTT123456789',
        'imported',
        'accepted, 2 versions, claim R00000007',
        'accepted, 2 versions, claim R00000007',
        'Yes'
      ]
    ])
  })

  test('shows only the latest report after two imports', async () => {
    const post = (cookie?: string) =>
      server.inject({
        method: 'POST',
        url: action,
        auth: { strategy: 'session', credentials: operator },
        headers: {
          'sec-fetch-site': 'same-origin',
          ...(cookie ? { cookie } : {})
        }
      })
    vi.mocked(importLegacyAgreementsUseCase)
      .mockResolvedValueOnce({ outcome: 'failed', message: 'First run' })
      .mockResolvedValueOnce({ outcome: 'reported', report })

    const first = await post()
    const cookie = (first.headers['set-cookie'] as string[])[0].split(';')[0]
    const second = await post(cookie)
    const latest =
      (second.headers['set-cookie'] as string[] | undefined)?.[0].split(
        ';'
      )[0] ?? cookie
    const shown = await view(latest)

    expect(shown.alert).toContain('The 1 Agreement is in GAS')
    expect(shown.alert).not.toContain('First run')
  })

  test('shows why the import gave no report', async () => {
    vi.mocked(importLegacyAgreementsUseCase).mockResolvedValue({
      outcome: 'failed',
      message: 'Legacy agreements source failed: FPTT1: agreement not found'
    })

    const { page: shown } = await runImport()

    expect(shown.alert).toContain('No report from the import')
    expect(shown.alert).toContain(
      'Legacy agreements source failed: FPTT1: agreement not found'
    )
    expect(shown.rows).toEqual([])
  })
})
