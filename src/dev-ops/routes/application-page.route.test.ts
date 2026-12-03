import { EJSON } from 'bson'
import { load, type CheerioAPI } from 'cheerio'
import type { Element } from 'domhandler'
import type { Server } from '@hapi/hapi'

import { statusCodes } from '../../common/status-codes.ts'
import { createServer } from '../../server/index.ts'
import { devOps } from '../index.ts'
import {
  expectTablesStyled,
  isOpenWithoutScript,
  linesOf
} from '../test-utils.ts'
import type { ApplicationPage } from '../use-cases/get-application-page.use-case.ts'
import { getApplicationPageUseCase } from '../use-cases/get-application-page.use-case.ts'
import { shellCatalogue } from '../use-cases/shell-catalogue.ts'
import {
  catalogue,
  storedApplication,
  toStoredBase64
} from '../use-cases/test-fixtures.ts'

vi.mock(import('../use-cases/shell-catalogue.ts'))
vi.mock(import('../use-cases/get-application-page.use-case.ts'), async () => ({
  ...(await vi.importActual<
    typeof import('../use-cases/get-application-page.use-case.ts')
  >('../use-cases/get-application-page.use-case.ts')),
  getApplicationPageUseCase: vi.fn()
}))
vi.mock(import('../../common/config.ts'))

const credentials = {
  user: { id: '6f1e9c2a-3b4d-4e5f-8a9b-0c1d2e3f4a5b', name: 'Ada Lovelace' },
  scope: ['FCP.GrantOperationsAdmin']
}

const now = new Date('2026-10-13T15:17:31.000Z')

const path = '/dev-ops/applications/woodland/gld-ssp-x9v'
const listed = '/dev-ops/applications?grant=woodland'

const names: ApplicationPage['header']['names'] = {
  phases: [
    { code: 'PHASE_PRE_AWARD', name: 'Pre award' },
    { code: 'PHASE_AWARD', name: 'Award' },
    { code: 'PHASE_POST_AWARD', name: null }
  ],
  stage: 'Review application',
  status: 'Application received'
}

const header: ApplicationPage['header'] = {
  clientRef: 'gld-ssp-x9v',
  code: 'woodland',
  position: {
    phase: 'PHASE_PRE_AWARD',
    stage: 'STAGE_REVIEW',
    status: 'STATUS_RECEIVED'
  },
  names,
  counterpart: { exists: true },
  fetchedAt: now.toISOString()
}

const overview: NonNullable<ApplicationPage['overview']> = {
  code: 'woodland',
  originalConfigVersion: '1.43.0',
  currentConfigVersion: '1.43.2',
  submittedAt: '2026-10-13T14:04:09.000Z',
  createdAt: '2026-10-13T14:04:09.000Z',
  updatedAt: '2026-10-13T14:04:51.000Z',
  identifiers: { sbi: '200000731', frn: '3000000731', crn: '4000000731' },
  series: {
    latestRef: 'gld-ssp-x9v',
    refs: ['gld-ssp-a1', 'gld-ssp-b7', 'gld-ssp-x9v'],
    members: [
      {
        clientRef: 'gld-ssp-a1',
        position: { phase: null, stage: null, status: 'STATUS_WITHDRAWN' },
        createdAt: '2026-10-08T10:12:00.000Z'
      },
      {
        clientRef: 'gld-ssp-b7',
        position: { phase: null, stage: null, status: 'STATUS_WITHDRAWN' },
        createdAt: '2026-10-10T16:40:00.000Z'
      },
      {
        clientRef: 'gld-ssp-x9v',
        position: header.position,
        createdAt: '2026-10-13T14:04:09.000Z'
      }
    ]
  },
  storedBytes: 2458
}

const outboxEvent = {
  service: 'gas' as const,
  box: 'outbox' as const,
  id: '6716a9c2e4b0a1f2c3d4e5f6',
  eventId: '7c1e0bd2-5f0a-4c4e-9b1d-0000174876e8',
  type: 'CreateCase',
  status: 'DEAD_LETTER',
  statusLabel: 'Dead letter',
  statusRole: 'error' as const,
  createdAt: '2026-10-13T14:05:00.000Z',
  latency: null,
  latencyTitle: 'Published'
}

const inboxEvent = {
  ...outboxEvent,
  box: 'inbox' as const,
  id: '6716a9c2e4b0a1f2c3d4e5f7',
  type: 'UpdateApplicationStatus',
  status: 'COMPLETED',
  statusLabel: 'Completed',
  statusRole: 'success' as const,
  createdAt: '2026-10-13T14:06:00.000Z'
}

const givenPage = (overrides: Partial<ApplicationPage> = {}) =>
  vi.mocked(getApplicationPageUseCase).mockResolvedValue({
    outcome: 'found',
    page: {
      header,
      overview,
      sourceErrors: [],
      sectionErrors: [],
      ...overrides
    }
  })

const givenTab = (overrides: Partial<ApplicationPage>) =>
  givenPage({ overview: undefined, ...overrides })

let server: Server

const viewPage = async (url = path) => {
  const { result, statusCode, headers } = await server.inject({
    method: 'GET',
    url,
    headers: { cookie: 'dev-ops-times=uk' },
    auth: { strategy: 'session', credentials }
  })

  const $ = load(result as unknown as string)
  expectTablesStyled($, headers['content-security-policy'])

  return { $, statusCode }
}

const flatten = (text: string) => text.replace(/\s+/g, ' ').trim()

const part = ($: CheerioAPI, testId: string) => $(`[data-testid="${testId}"]`)

const textOf = ($: CheerioAPI, testId: string) =>
  flatten(part($, testId).text())

/** An alert's title, then its text, without its buttons. */
const alertOf = ($: CheerioAPI, testId: string) => {
  const alert = part($, testId)

  return {
    title: flatten(alert.find('.gpa-alert-title').text()),
    text: flatten(alert.find('.gpa-alert-title').next().text()),
    buttons: alert
      .find('.gpa-alert-actions a')
      .toArray()
      .map((a) => ({ text: flatten($(a).text()), href: $(a).attr('href') }))
  }
}

/** Each fact of a FactsCard as label, then value. */
const factsOf = ($: CheerioAPI, testId: string) =>
  part($, testId)
    .find('dt')
    .toArray()
    .map((dt) => [flatten($(dt).text()), flatten($(dt).next('dd').text())])

const columnsOf = ($: CheerioAPI, testId: string) =>
  part($, testId)
    .find('thead th')
    .toArray()
    .map((th) => flatten($(th).text()))

/** A cell's text, with a space between the parts an Inline lays side by side. */
const cellText = ($: CheerioAPI, td: Element) => {
  const parts = $(td).find('.gpa-inline').children()

  return parts.length
    ? parts
        .toArray()
        .map((child) => flatten($(child).text()))
        .join(' ')
    : flatten($(td).text())
}

const rowsOf = ($: CheerioAPI, testId: string) =>
  part($, testId)
    .find('tbody tr')
    .toArray()
    .map((tr) =>
      $(tr)
        .find('td[role="cell"]')
        .toArray()
        .map((td) => cellText($, td))
    )

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)

  server = await createServer()
  await server.register([devOps])
  await server.initialize()
})

beforeEach(() => {
  givenPage()
  vi.mocked(shellCatalogue).mockReturnValue(catalogue)
})

afterAll(async () => {
  vi.useRealTimers()
  await server.stop()
})

describe('the application page, loaded (A1)', () => {
  test("reads the application's Overview", async () => {
    const { statusCode } = await viewPage()

    expect(statusCode).toBe(statusCodes.ok)
    expect(getApplicationPageUseCase).toHaveBeenCalledWith(
      { code: 'woodland', clientRef: 'gld-ssp-x9v' },
      'overview'
    )
  })

  test('heads the page with the reference in mono, the status by name and a Copy reference button', async () => {
    const { $ } = await viewPage()

    expect($('title').text()).toBe('Application gld-ssp-x9v – Grants Platform')
    expect(textOf($, 'record-title')).toBe('gld-ssp-x9v')
    expect(part($, 'record-title').hasClass('gpa-mono')).toBe(true)
    expect(flatten($('.gpa-pageheader .gpa-status').text())).toBe(
      'Application received'
    )
    expect($('.gpa-pageheader .gpa-dot').hasClass('gpa-dot-neutral')).toBe(true)
    expect($('.gpa-pageheader gpa-copy').attr('data-value')).toBe('gld-ssp-x9v')
    expect(flatten($('.gpa-pageheader gpa-copy').text())).toBe('Copy reference')
    expect($('.gpa-pageheader [data-gpa-copy]').is('[hidden]')).toBe(false)
  })

  test('has no grant version in the header', async () => {
    const { $ } = await viewPage()

    expect($('.gpa-pageheader').text()).not.toContain('1.43.2')
  })

  test('goes back to the list it was opened from, and keeps it on every tab', async () => {
    const { $ } = await viewPage(`${path}?back=${encodeURIComponent(listed)}`)
    const back = encodeURIComponent(listed)

    expect(part($, 'record-back').attr('href')).toBe(listed)
    expect(textOf($, 'record-back')).toBe('Back to Applications')
    expect(
      $('nav.gpa-tabs a')
        .toArray()
        .map((a) => [flatten($(a).text()), $(a).attr('href')])
    ).toEqual([
      ['Overview', `${path}?back=${back}`],
      ['Events', `${path}?tab=events&back=${back}`],
      ['Raw', `${path}?tab=raw&back=${back}`]
    ])
    expect($('nav.gpa-tabs [aria-current="page"]').text()).toBe('Overview')
  })

  test('keeps the later page of the list it was opened from, back from every tab and every event', async () => {
    const later = `${listed}&cursor=eyJpZCI6IjY3In0`
    givenTab({ events: { rows: [outboxEvent], more: false } })

    const { $ } = await viewPage(
      `${path}?tab=events&back=${encodeURIComponent(later)}`
    )
    const eventsTab = `${path}?tab=events&back=${encodeURIComponent(later)}`

    expect(part($, 'record-back').attr('href')).toBe(later)
    expect($('nav.gpa-tabs a').first().attr('href')).toBe(
      `${path}?back=${encodeURIComponent(later)}`
    )
    expect(part($, 'record-events').find('a.gpa-rowlink').attr('href')).toBe(
      `/dev-ops/events/gas/outbox/6716a9c2e4b0a1f2c3d4e5f6?back=${encodeURIComponent(eventsTab)}`
    )
  })

  test('goes back to the rows the list had shown, landing on the row it was opened from', async () => {
    const shown = '/dev-ops/applications?through=2&grant=woodland#row-2-1'

    const { $ } = await viewPage(`${path}?back=${encodeURIComponent(shown)}`)

    expect(part($, 'record-back').attr('href')).toBe(shown)
    expect(textOf($, 'record-back')).toBe('Back to Applications')
    expect($('nav.gpa-tabs a').eq(1).attr('href')).toBe(
      `${path}?tab=events&back=${encodeURIComponent(shown)}`
    )
  })

  test('opens Times from the address, keeping the tab and the list it goes back to', async () => {
    const page = `${path}?tab=raw&back=${encodeURIComponent(listed)}`
    const { $, statusCode } = await viewPage(`${page}&times=open`)

    expect(statusCode).toBe(statusCodes.ok)
    expect(isOpenWithoutScript($, 'times-dialog')).toBe(true)
    expect($('#times-dialog .gpa-dialog-close').attr('href')).toBe(page)
    expect(part($, 'record-back').attr('href')).toBe(listed)
    expect($('nav.gpa-tabs [aria-current="page"]').text()).toBe('Raw')
  })

  test('goes back to, and sits under, Applications when opened from no list', async () => {
    const { $ } = await viewPage()

    expect(part($, 'record-back').attr('href')).toBe('/dev-ops/applications')
    expect(
      part($, 'shell-nav').find('[aria-current="page"]').attr('href')
    ).toBe('/dev-ops/applications')
  })

  test('sits under Applications when opened from Explore, and goes back to the run', async () => {
    const back = '/dev-ops/explore?run=run-1&through=2'
    const { $ } = await viewPage(`${path}?back=${encodeURIComponent(back)}`)

    expect(part($, 'record-back').attr('href')).toBe(back)
    expect(
      part($, 'shell-nav').find('[aria-current="page"]').attr('href')
    ).toBe('/dev-ops/applications')
  })

  test('shows where the application is: the phases as steps, at its own, then the stage', async () => {
    const { $ } = await viewPage()
    const where = part($, 'record-where')

    expect(flatten(where.find('.gpa-card-head').text())).toBe(
      'Where the application is'
    )
    expect(
      where
        .find('.gpa-step-label')
        .toArray()
        .map((label) => $(label).contents().first().text())
    ).toEqual(['Pre award', 'Award', 'Post award'])
    expect(
      flatten(where.find('[aria-current="step"] .gpa-step-label').text())
    ).toBe('Pre award — Current')
    expect(factsOf($, 'record-where')).toEqual([
      ['Stage', 'Review application']
    ])
  })

  test('offers to open the case, which comes back to this application', async () => {
    const { $ } = await viewPage(`${path}?back=${encodeURIComponent(listed)}`)
    const card = part($, 'record-counterpart')

    expect(flatten(card.find('.gpa-card-head').text())).toBe('Case')
    expect(flatten(card.find('.gpa-card-body .gpa-text-default').text())).toBe(
      'Caseworking holds the case for this application.'
    )
    expect(flatten(card.find('a.gpa-btn').text())).toBe('Open case')
    expect(card.find('a.gpa-btn').attr('href')).toBe(
      `/dev-ops/cases/woodland/gld-ssp-x9v?back=${encodeURIComponent(`${path}?back=${encodeURIComponent(listed)}`)}`
    )
  })

  test('says the grant version, linked back to this application, and when it was submitted', async () => {
    const { $ } = await viewPage()
    const link = part($, 'application-details').find('a.gpa-link')

    expect(factsOf($, 'application-details')).toEqual([
      ['Grant', 'woodland@1.43.2'],
      ['Submitted', '13 Oct 2026 15:04']
    ])
    expect(link.find('.gpa-mono').text()).toBe('woodland@1.43.2')
    expect(link.attr('href')).toBe(
      `/dev-ops/grants/woodland/1.43.2?back=${encodeURIComponent(path)}`
    )
  })

  test('writes times with no zone, and the seconds and zone in their title', async () => {
    const { $ } = await viewPage()
    const time = part($, 'application-details').find('time')

    expect(time.text()).toBe('13\u00a0Oct 2026 15:04')
    expect(time.attr('title')).toBe('13 Oct 2026 15:04:09 BST')
    expect(time.attr('datetime')).toBe('2026-10-13T14:04:09Z')
  })

  test('has no Created, Reference, Size or starting version rows', async () => {
    const { $ } = await viewPage()
    const labels = factsOf($, 'application-details').map(([label]) => label)

    expect(labels).not.toContain('Created')
    expect(labels).not.toContain('Reference')
    expect(labels).not.toContain('Size')
    expect(part($, 'application-details').text()).not.toContain('1.43.0')
  })

  test('lists the identifiers in mono, each with a copy button', async () => {
    const { $ } = await viewPage()
    const card = part($, 'application-identifiers')

    expect(factsOf($, 'application-identifiers')).toEqual([
      ['SBI', '200000731'],
      ['FRN', '3000000731'],
      ['CRN', '4000000731']
    ])
    expect(card.find('dd.gpa-dd-id')).toHaveLength(3)
    expect(
      card
        .find('gpa-copy')
        .toArray()
        .map((copy) => $(copy).attr('data-value'))
    ).toEqual(['200000731', '3000000731', '4000000731'])
  })

  test('shows the series, oldest first, viewing this one and the older ones replaced', async () => {
    const { $ } = await viewPage(`${path}?back=${encodeURIComponent(listed)}`)
    const series = part($, 'record-series')

    expect(flatten(series.find('h2').text())).toBe('Series')
    expect(flatten(series.find('.gpa-section-desc').text())).toBe(
      'Oldest first. Each one replaces the one before it; GAS only acts on the newest.'
    )
    expect(columnsOf($, 'record-series')).toEqual(['Reference', 'Created'])
    expect(rowsOf($, 'record-series')).toEqual([
      ['gld-ssp-a1 Replaced', '8 Oct 2026 11:12'],
      ['gld-ssp-b7 Replaced', '10 Oct 2026 17:40'],
      ['gld-ssp-x9v Viewing', '13 Oct 2026 15:04']
    ])
    expect(series.find('tr.is-selected').text()).toContain('gld-ssp-x9v')
    expect(series.find('tr.is-selected a')).toHaveLength(0)
    expect(series.find('a').first().attr('href')).toBe(
      `/dev-ops/applications/woodland/gld-ssp-a1?back=${encodeURIComponent(listed)}`
    )
  })

  test('has no replaced alert on the newest in its series', async () => {
    const { $ } = await viewPage()

    expect(part($, 'record-alert')).toHaveLength(0)
  })

  test('draws no inline styles', async () => {
    const { $ } = await viewPage()

    expect($('[style]')).toHaveLength(0)
  })
})

describe('the Case card', () => {
  test('says Caseworking has no case, and finds its CreateCase event in the outbox, any search held cleared (A2)', async () => {
    givenPage({ header: { ...header, counterpart: { exists: false } } })

    const { $ } = await viewPage()
    const card = part($, 'record-counterpart')

    expect(flatten(card.find('.gpa-empty-title').text())).toBe(
      'No case for this application'
    )
    expect(flatten(card.find('.gpa-empty-body').text())).toBe(
      'Caseworking holds no case with this reference. GAS sends CreateCase when the application arrives; check the outbox for it.'
    )
    expect(flatten(card.find('a.gpa-btn').text())).toBe(
      'Find its CreateCase event'
    )
    expect(card.find('a.gpa-btn').attr('href')).toBe(
      '/dev-ops/events/gas?queue=outbox&event=CreateCase&clear=all'
    )
    expect(card.find('[data-icon="briefcase"]')).toHaveLength(1)
  })

  test('leaves the button out when no list holds GAS’s events', async () => {
    vi.mocked(shellCatalogue).mockReturnValue({
      ...catalogue,
      buckets: catalogue.buckets.slice(1)
    })
    givenPage({ header: { ...header, counterpart: { exists: false } } })

    const { $ } = await viewPage()

    expect(part($, 'record-counterpart').find('a')).toHaveLength(0)
  })

  test("says Caseworking didn't say, and still opens the case its ref names (R1)", async () => {
    givenPage({ header: { ...header, counterpart: null } })

    const { $ } = await viewPage()
    const card = part($, 'record-counterpart')

    expect(flatten(card.find('.gpa-card-body .gpa-text-default').text())).toBe(
      'Caseworking didn’t say whether it holds a case for this application.'
    )
    expect(card.find('a.gpa-btn').attr('href')).toBe(
      `/dev-ops/cases/woodland/gld-ssp-x9v?back=${encodeURIComponent(path)}`
    )
  })
})

describe('the series', () => {
  test('says this one was replaced, with a way to the newest, when viewing a replaced one (A3)', async () => {
    givenPage({
      overview: {
        ...overview,
        series: {
          ...overview.series!,
          latestRef: 'gld-ssp-c4',
          refs: ['gld-ssp-a1', 'gld-ssp-x9v', 'gld-ssp-c4'],
          members: [
            overview.series!.members![0],
            overview.series!.members![2],
            {
              clientRef: 'gld-ssp-c4',
              position: header.position,
              createdAt: '2026-10-14T09:00:00.000Z'
            }
          ]
        }
      }
    })

    const { $ } = await viewPage()

    expect(alertOf($, 'record-alert')).toEqual({
      title: 'This application was replaced by gld-ssp-c4.',
      text: 'GAS only acts on the newest in the series. This one is kept for its history.',
      buttons: [
        {
          text: 'Open gld-ssp-c4',
          href: '/dev-ops/applications/woodland/gld-ssp-c4'
        }
      ]
    })
    expect(part($, 'record-alert').hasClass('gpa-alert-info')).toBe(true)
    expect(rowsOf($, 'record-series').map(([ref]) => ref)).toEqual([
      'gld-ssp-a1 Replaced',
      'gld-ssp-x9v Viewing',
      'gld-ssp-c4'
    ])
  })

  test('lists the references alone when GAS sent only those (A4)', async () => {
    givenPage({
      overview: {
        ...overview,
        series: {
          latestRef: 'gld-ssp-x9v',
          refs: ['gld-ssp-a1', 'gld-ssp-x9v']
        }
      }
    })

    const { $ } = await viewPage()

    expect(columnsOf($, 'record-series')).toEqual(['Reference'])
    expect(
      flatten(part($, 'record-series').find('.gpa-section-desc').text())
    ).toBe(
      'Oldest first. GAS sent only the references, so their dates aren’t shown. Open one to see it.'
    )
    expect(rowsOf($, 'record-series')).toEqual([
      ['gld-ssp-a1 Replaced'],
      ['gld-ssp-x9v Viewing']
    ])
  })

  test.each([
    ['one member', { latestRef: 'gld-ssp-x9v', refs: ['gld-ssp-x9v'] }],
    ['none', null]
  ])('has no series section with %s (A5)', async (_, series) => {
    givenPage({ overview: { ...overview, series } })

    const { $ } = await viewPage()

    expect(part($, 'record-series')).toHaveLength(0)
    expect(part($, 'record-alert')).toHaveLength(0)
  })
})

describe('Details', () => {
  test('shows Updated when it differs from Submitted to the minute', async () => {
    givenPage({
      overview: { ...overview, updatedAt: '2026-10-13T14:09:00.000Z' }
    })

    const { $ } = await viewPage()

    expect(factsOf($, 'application-details')).toEqual([
      ['Grant', 'woodland@1.43.2'],
      ['Submitted', '13 Oct 2026 15:04'],
      ['Updated', '13 Oct 2026 15:09']
    ])
  })

  test('says the code alone, with no link, when no version was recorded', async () => {
    givenPage({ overview: { ...overview, currentConfigVersion: null } })

    const { $ } = await viewPage()
    const version = part($, 'application-details').find('dd').first()

    expect(flatten(version.text())).toBe('woodland, version not recorded')
    expect(version.find('a')).toHaveLength(0)
    expect(version.find('.gpa-text-subtle')).toHaveLength(1)
  })

  test('draws the sign for a missing value, with no copy button, for an identifier GAS has not got', async () => {
    givenPage({
      overview: {
        ...overview,
        identifiers: { sbi: '200000731', frn: null, crn: null }
      }
    })

    const { $ } = await viewPage()
    const card = part($, 'application-identifiers')

    expect(card.find('.gpa-fact-empty')).toHaveLength(2)
    expect(card.find('gpa-copy')).toHaveLength(1)
  })

  test('shows a submitted date GAS stored as something else as it is', async () => {
    givenPage({ overview: { ...overview, submittedAt: '13/10/2026' } })

    const { $ } = await viewPage()

    expect(factsOf($, 'application-details')[1]).toEqual([
      'Submitted',
      '13/10/2026'
    ])
  })
})

describe('without the names of its phases (R3)', () => {
  beforeEach(() => {
    givenPage({ header: { ...header, names: null } })
  })

  test('says the phase and stage, readable, with no stepper', async () => {
    const { $ } = await viewPage()

    expect(part($, 'record-where').find('.gpa-stepper')).toHaveLength(0)
    expect(factsOf($, 'record-where')).toEqual([
      ['Phase', 'Pre award'],
      ['Stage', 'Review']
    ])
    expect(flatten($('.gpa-pageheader .gpa-status').text())).toBe('Received')
  })

  test('draws the sign for a missing value for a position the application has not got', async () => {
    givenPage({
      header: {
        ...header,
        position: { phase: null, stage: null, status: null },
        names: null
      }
    })

    const { $ } = await viewPage()

    expect(factsOf($, 'record-where')).toEqual([
      ['Phase', '—'],
      ['Stage', '—']
    ])
    expect($('.gpa-pageheader .gpa-status')).toHaveLength(0)
  })

  test('places the application by the names it has when its phase is not among them', async () => {
    givenPage({
      header: {
        ...header,
        names: {
          phases: [{ code: 'PHASE_CLAIM', name: 'Claim' }],
          stage: null,
          status: null
        }
      }
    })

    const { $ } = await viewPage()

    expect(part($, 'record-where').find('.gpa-stepper')).toHaveLength(0)
    expect(factsOf($, 'record-where')).toEqual([
      ['Phase', 'Pre award'],
      ['Stage', 'Review']
    ])
  })

  test('steps through the phases GAS names, with the stage and status readable when it names neither', async () => {
    givenPage({
      header: { ...header, names: { ...names, stage: null, status: null } }
    })

    const { $ } = await viewPage()

    expect(part($, 'record-where').find('.gpa-stepper')).toHaveLength(1)
    expect(factsOf($, 'record-where')).toEqual([['Stage', 'Review']])
    expect(flatten($('.gpa-pageheader .gpa-status').text())).toBe('Received')
  })
})

describe('the status in the header, on every tab', () => {
  const tabs: [string, string, Partial<ApplicationPage>][] = [
    ['Overview', path, {}],
    [
      'Events',
      `${path}?tab=events`,
      { overview: undefined, events: { rows: [outboxEvent], more: false } }
    ],
    [
      'Raw',
      `${path}?tab=raw`,
      { overview: undefined, document: toStoredBase64(storedApplication) }
    ]
  ]

  test.each(tabs)(
    '%s: names it as the header names it',
    async (_, url, tab) => {
      givenPage(tab)

      const { $ } = await viewPage(url)

      expect(flatten($('.gpa-pageheader .gpa-status').text())).toBe(
        'Application received'
      )
    }
  )

  test.each(tabs)(
    '%s: says it readable when the header has no names',
    async (_, url, tab) => {
      givenPage({ ...tab, header: { ...header, names: null } })

      const { $ } = await viewPage(url)

      expect(flatten($('.gpa-pageheader .gpa-status').text())).toBe('Received')
    }
  )
})

describe('an Overview with nothing to show', () => {
  test('says the tab could not be read, with Try again, when GAS failed it (R5)', async () => {
    givenPage({
      overview: null,
      sectionErrors: [{ section: 'overview', message: 'GAS timed out' }]
    })

    const { $ } = await viewPage()

    expect(alertOf($, 'record-tab-error')).toEqual({
      title: 'This tab couldn’t be read.',
      text: 'GAS returned an unexpected answer for this application’s details. The rest of the page is unaffected.',
      buttons: [{ text: 'Try again', href: path }]
    })
    expect($('.gpa-columns-aside')).toHaveLength(0)
    expect($.html()).not.toContain('GAS timed out')
  })

  test('says GAS returned no data when it sent none (R2)', async () => {
    givenPage({ overview: null })

    const { $ } = await viewPage()

    expect(alertOf($, 'record-tab-nothing').title).toBe(
      'GAS returned no data for this tab.'
    )
    expect(part($, 'record-where')).toHaveLength(0)
  })
})

describe('the Events tab', () => {
  const eventsPath = `${path}?tab=events`

  test('reads the Events tab', async () => {
    givenTab({ events: { rows: [outboxEvent], more: false } })

    const { $ } = await viewPage(eventsPath)

    expect(getApplicationPageUseCase).toHaveBeenCalledWith(
      { code: 'woodland', clientRef: 'gld-ssp-x9v' },
      'events'
    )
    expect($('.gpa-columns-aside')).toHaveLength(0)
  })

  test("lists GAS's events, each opening its page and coming back to this tab", async () => {
    givenTab({ events: { rows: [inboxEvent, outboxEvent], more: false } })

    const { $ } = await viewPage(eventsPath)
    const table = part($, 'record-events')

    expect(columnsOf($, 'record-events')).toEqual([
      'Event',
      'Queue',
      'Status',
      'Created'
    ])
    expect(rowsOf($, 'record-events')).toEqual([
      ['UpdateApplicationStatus', 'Inbox', 'Completed', '13 Oct 2026 15:06'],
      ['CreateCase', 'Outbox', 'Dead letter', '13 Oct 2026 15:05']
    ])
    expect(table.find('a.gpa-rowlink').last().attr('href')).toBe(
      `/dev-ops/events/gas/outbox/6716a9c2e4b0a1f2c3d4e5f6?back=${encodeURIComponent(eventsPath)}`
    )
    expect(table.find('.gpa-dot-danger')).toHaveLength(1)
    expect(table.find('.gpa-dot-success')).toHaveLength(1)
    expect(table.find('tr.is-link')).toHaveLength(2)
  })

  test('says it shows only the newest 50 from each queue when there are more (A6)', async () => {
    givenTab({ events: { rows: [outboxEvent], more: true } })

    const { $ } = await viewPage(eventsPath)

    expect(flatten(part($, 'record-events').find('.gpa-listfoot').text())).toBe(
      'Showing the newest 50 from each GAS queue.'
    )
  })

  test('says GAS holds no events for the application (A7)', async () => {
    givenTab({ events: { rows: [], more: false } })

    const { $ } = await viewPage(eventsPath)
    const empty = part($, 'record-events').find('.gpa-empty')

    expect(flatten(empty.find('.gpa-empty-title').text())).toBe(
      'No events found'
    )
    expect(flatten(empty.find('.gpa-empty-body').text())).toBe(
      'GAS holds no events for this application. Events past their deletion date aren’t listed.'
    )
    expect(part($, 'record-events').find('.gpa-listfoot')).toHaveLength(0)
  })

  test('names the sources it could not read, and still shows the rest (A8)', async () => {
    givenTab({
      events: { rows: [outboxEvent], more: false },
      sourceErrors: [{ hop: 'GAS inbox' }]
    })

    const { $ } = await viewPage(eventsPath)

    expect(alertOf($, 'record-events-partial')).toEqual({
      title: 'Some event sources are unavailable: GAS inbox.',
      text: 'Showing the rest.',
      buttons: []
    })
    expect(part($, 'record-events-partial').hasClass('gpa-alert-warning')).toBe(
      true
    )
    expect(rowsOf($, 'record-events')).toHaveLength(1)
  })

  test('says the results are incomplete, not that GAS holds none, when no source that answered had any', async () => {
    givenTab({
      events: { rows: [], more: false },
      sourceErrors: [{ hop: 'GAS inbox' }]
    })

    const { $ } = await viewPage(eventsPath)
    const empty = part($, 'record-events').find('.gpa-empty')

    expect(alertOf($, 'record-events-partial').title).toBe(
      'Some event sources are unavailable: GAS inbox.'
    )
    expect(flatten(empty.find('.gpa-empty-title').text())).toBe(
      'No events from the sources that answered'
    )
    expect(flatten(empty.find('.gpa-empty-body').text())).toBe(
      'The results are incomplete: the sources above couldn’t be read. Try again in a moment.'
    )
  })

  test('says the tab could not be read, with Try again and no table (A9)', async () => {
    givenTab({
      events: null,
      sectionErrors: [{ section: 'events', message: 'GAS timed out' }]
    })

    const { $ } = await viewPage(eventsPath)

    expect(alertOf($, 'record-tab-error')).toEqual({
      title: 'This tab couldn’t be read.',
      text: 'GAS returned an unexpected answer for this application’s events. The rest of the page is unaffected.',
      buttons: [{ text: 'Try again', href: eventsPath }]
    })
    expect(part($, 'record-tab-error').hasClass('gpa-alert-danger')).toBe(true)
    expect(part($, 'record-events')).toHaveLength(0)
    expect($.html()).not.toContain('GAS timed out')
  })
})

describe('the Raw tab', () => {
  const rawPath = `${path}?tab=raw`

  test('prints the stored document as stored, every object and list open, with Copy', async () => {
    givenTab({ document: toStoredBase64(storedApplication), storedBytes: 512 })

    const { $ } = await viewPage(rawPath)
    const card = part($, 'record-raw')
    const printout = part($, 'record-raw-document')

    expect(flatten(card.find('.gpa-card-head h2').text())).toBe(
      'Stored document'
    )
    expect(flatten(card.find('.gpa-card-head gpa-copy').text())).toBe('Copy')
    expect(printout.attr('aria-label')).toBe('Stored document')
    expect(linesOf($, printout)).toEqual([
      '{',
      "  _id: ObjectId('6650c1f2a9e4b1d07c20bd91'),",
      "  clientRef: 'gld-ssp-x9v',",
      "  code: 'woodland',",
      "  submittedAt: ISODate('2026-10-01T09:00:00.000Z'),",
      '  answers: {',
      '    hectares: 12,',
      '    parcelCount: 2,',
      '    parcels: [',
      '      {',
      "        id: 'SX1',",
      '        area: {',
      '          ha: 1.5',
      '        }',
      '      },',
      '      {',
      "        id: 'SX2',",
      '        area: {',
      '          ha: 10.5',
      '        }',
      '      }',
      '    ]',
      '  },',
      '  identifiers: {',
      "    sbi: '106000000',",
      "    frn: '1102000000'",
      '  },',
      "  sequence: Long('9007199254740993')",
      '}'
    ])
    expect(printout.find('.gpa-doc-code details:not(.m)')).toHaveLength(7)
    expect(
      printout.find('.gpa-doc-code details:not(.m):not([open])')
    ).toHaveLength(0)
    expect(card.find('pre').not(printout.find('.gpa-doc-code'))).toHaveLength(0)
  })

  test('copies canonical Extended JSON, which parses back to the document with its types', async () => {
    givenTab({ document: toStoredBase64(storedApplication) })

    const { $ } = await viewPage(rawPath)
    const copied = part($, 'record-raw').find('gpa-copy').attr('data-value')

    expect(copied).toBe(EJSON.stringify(storedApplication, { relaxed: false }))
    expect(EJSON.parse(copied ?? '', { relaxed: false })).toEqual(
      storedApplication
    )
  })

  test('opens every level and every list item, past six levels and five items', async () => {
    givenTab({
      document: toStoredBase64({
        a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } },
        items: [1, 2, 3, 4, 5, 6, 7]
      })
    })

    const { $ } = await viewPage(rawPath)
    const printout = part($, 'record-raw-document')

    expect(printout.find('details:not([open])')).toHaveLength(0)
    expect(printout.text()).not.toContain('more')
    expect(linesOf($, printout)).toContain('                h: 1')
    expect(linesOf($, printout)).toContain('    7')
  })

  test('says the tab could not be read when the bytes GAS sent are not BSON', async () => {
    givenTab({ document: Buffer.from('not bson').toString('base64') })

    const { $ } = await viewPage(rawPath)

    expect(alertOf($, 'record-tab-error')).toEqual({
      title: 'This tab couldn’t be read.',
      text: 'GAS returned an unexpected answer for this application’s stored document. The rest of the page is unaffected.',
      buttons: [{ text: 'Try again', href: rawPath }]
    })
    expect(part($, 'record-raw-document')).toHaveLength(0)
  })

  test('says the document is too large, with its size (A10)', async () => {
    givenTab({
      document: null,
      storedBytes: 2516582,
      sectionErrors: [{ section: 'raw', message: 'too large to show' }]
    })

    const { $ } = await viewPage(rawPath)
    const card = part($, 'record-raw')

    expect(flatten(card.find('.gpa-empty-title').text())).toBe(
      'Too large to show'
    )
    expect(flatten(card.find('.gpa-empty-body').text())).toBe(
      'The stored application is 2.4 MiB, too large for this page.'
    )
    expect(card.find('[data-icon="file-exclamation-point"]')).toHaveLength(1)
  })

  test('says a document within the cap has too many values to print', async () => {
    givenTab({
      document: null,
      storedBytes: 784179,
      sectionErrors: [{ section: 'raw', message: 'too large to show' }]
    })

    const { $ } = await viewPage(rawPath)

    expect(flatten(part($, 'record-raw').find('.gpa-empty-body').text())).toBe(
      'The stored application is 765.8 KiB, with too many values to print on a page.'
    )
  })

  test('says it is too large without a size when GAS sent none (R8)', async () => {
    givenTab({
      document: null,
      storedBytes: null,
      sectionErrors: [{ section: 'raw', message: 'too large to show' }]
    })

    const { $ } = await viewPage(rawPath)

    expect(flatten(part($, 'record-raw').find('.gpa-empty-body').text())).toBe(
      'The stored application is too large to show on this page.'
    )
  })

  test('says the tab could not be read when GAS failed it (R4)', async () => {
    givenTab({
      document: null,
      sectionErrors: [{ section: 'raw', message: 'GAS timed out' }]
    })

    const { $ } = await viewPage(rawPath)

    expect(alertOf($, 'record-tab-error')).toEqual({
      title: 'This tab couldn’t be read.',
      text: 'GAS returned an unexpected answer for this application’s stored document. The rest of the page is unaffected.',
      buttons: [{ text: 'Try again', href: rawPath }]
    })
  })

  test('says the tab could not be read when GAS sent no document and no Raw error, breaking its contract', async () => {
    givenTab({ document: null })

    const { $ } = await viewPage(rawPath)

    expect(alertOf($, 'record-tab-error')).toEqual({
      title: 'This tab couldn’t be read.',
      text: 'GAS returned an unexpected answer for this application’s stored document. The rest of the page is unaffected.',
      buttons: [{ text: 'Try again', href: rawPath }]
    })
    expect(part($, 'record-tab-nothing')).toHaveLength(0)
  })
})

describe('an application GAS could not show', () => {
  test.each([
    [
      'unavailable (A11)',
      'unavailable',
      { kind: 'errored' },
      statusCodes.serviceUnavailable,
      'This application couldn’t be loaded.',
      'GAS answered with an error. Nothing has changed — try again in a moment.'
    ],
    [
      'timed out (A12)',
      'timed-out',
      { kind: 'timed-out' },
      statusCodes.gatewayTimeout,
      'This application couldn’t be loaded.',
      'GAS timed out waiting for it. Nothing has changed — try again in a moment.'
    ]
  ] as const)(
    'says why when GAS is %s, with Try again and the way back',
    async (_, outcome, failure, code, title, text) => {
      vi.mocked(getApplicationPageUseCase).mockResolvedValue({
        outcome,
        page: null,
        failure
      })

      const { $, statusCode } = await viewPage(
        `${path}?back=${encodeURIComponent(listed)}`
      )

      expect(statusCode).toBe(code)
      expect(alertOf($, `record-missing-${outcome}`)).toEqual({
        title,
        text,
        buttons: [
          {
            text: 'Try again',
            href: `${path}?back=${encodeURIComponent(listed)}`
          },
          { text: 'Back to Applications', href: listed }
        ]
      })
      expect(textOf($, 'record-missing-title')).toBe('gld-ssp-x9v')
    }
  )

  test('says GAS couldn’t be reached when it is stopped', async () => {
    vi.mocked(getApplicationPageUseCase).mockResolvedValue({
      outcome: 'unavailable',
      page: null,
      failure: { kind: 'not-connected' }
    })

    const { $ } = await viewPage()

    expect(alertOf($, 'record-missing-unavailable')).toMatchObject({
      title: 'This application couldn’t be loaded.',
      text: 'GAS couldn’t be reached. Nothing has changed — try again in a moment.'
    })
  })

  test('names its own list, as the navigation does, when GAS could not say what the lists are', async () => {
    vi.mocked(shellCatalogue).mockReturnValue(null)
    vi.mocked(getApplicationPageUseCase).mockResolvedValue({
      outcome: 'unavailable',
      page: null,
      failure: { kind: 'not-connected' }
    })

    const { $ } = await viewPage()

    expect(alertOf($, 'record-missing-unavailable').buttons[1]).toEqual({
      text: 'Back to Applications',
      href: '/dev-ops/applications'
    })
  })

  test('says GAS has no such application for the grant (A13)', async () => {
    vi.mocked(getApplicationPageUseCase).mockResolvedValue({
      outcome: 'not-found',
      page: null
    })

    const { $, statusCode } = await viewPage()
    const notFound = part($, 'record-missing-not-found')

    expect(statusCode).toBe(statusCodes.notFound)
    expect(flatten(notFound.find('.gpa-empty-title').text())).toBe(
      'GAS has no application gld-ssp-x9v for woodland.'
    )
    expect(flatten(notFound.find('.gpa-empty-body').text())).toBe(
      'Check the reference and the grant — a reference belongs to one grant. Search for it from Applications.'
    )
    expect(notFound.find('a.gpa-btn').attr('href')).toBe(
      '/dev-ops/applications'
    )
  })

  test('a missing one opened from Explore sits under Applications too', async () => {
    vi.mocked(getApplicationPageUseCase).mockResolvedValue({
      outcome: 'not-found',
      page: null
    })

    const { $ } = await viewPage(
      `${path}?back=${encodeURIComponent('/dev-ops/explore?run=run-1')}`
    )

    expect(
      part($, 'shell-nav').find('[aria-current="page"]').attr('href')
    ).toBe('/dev-ops/applications')
  })

  test('refuses a tab the application page has not got', async () => {
    const { statusCode } = await viewPage(`${path}?tab=answers`)

    expect(statusCode).toBe(statusCodes.badRequest)
  })
})

describe('Find others', () => {
  test('is in the header, three Explore items, each a post naming this application by its page', async () => {
    const { $ } = await viewPage(`${path}?tab=raw`)
    const items = part($, 'find-others-item')
    const form = $(`#${items.first().attr('form')}`)

    expect(flatten(part($, 'find-others').text())).toBe('Find others')
    expect($('.gpa-pageheader').find(part($, 'find-others'))).toHaveLength(1)
    expect(
      items.toArray().map((item) => ({
        text: flatten($(item).find('.gpa-menuitem-label').text()),
        meta: flatten($(item).find('.gpa-menuitem-meta').text()),
        icon: $(item).find('svg').attr('data-icon'),
        type: $(item).attr('type'),
        name: $(item).attr('name'),
        value: $(item).attr('value')
      }))
    ).toEqual(
      [
        ['Applications under this business name', 'applications-by-business'],
        ['Cases for this business, by stage', 'cases-by-sbi'],
        ['Payments to this business', 'payments-by-sbi']
      ].map(([text, value]) => ({
        text,
        meta: 'Explore',
        icon: 'telescope',
        type: 'submit',
        name: 'find',
        value
      }))
    )
    expect(form.attr('method')).toBe('post')
    expect(form.attr('action')).toBe('/dev-ops/explore')
    expect(form.find('input[name="record"]').val()).toBe(path)
  })
})
