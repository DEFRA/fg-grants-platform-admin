// @vitest-environment happy-dom
import type { Server } from '@hapi/hapi'

import { createServer } from '../../server/index.ts'
import { devOps } from '../index.ts'
import type { EventDetail } from '../repositories/events.repository.ts'
import { findEvent, redriveEvent } from '../repositories/events.repository.ts'
import { shellCatalogue } from '../use-cases/shell-catalogue.ts'
import { fullCatalogue } from '../use-cases/test-fixtures.ts'

vi.mock(import('../use-cases/shell-catalogue.ts'))
vi.mock(import('../repositories/events.repository.ts'), async (original) => ({
  ...(await original()),
  findEvent: vi.fn(),
  redriveEvent: vi.fn()
}))

const credentials = {
  user: { name: 'Ada Lovelace' },
  scope: ['FCP.GrantOperationsAdmin']
}

const id = '665f1c2e9a1b2c3d4e5f6a7b'
const path = `/dev-ops/events/gas/outbox/${id}`

const resubmitted: EventDetail = {
  eventId: '5208709c-e2d5-4870-b6ae-ff168bf65726',
  eventType: 'AgreementStatusUpdated',
  status: 'RESUBMITTED',
  statusLabel: 'Resubmitted',
  statusRole: 'warning',
  attempts: '0/5',
  createdAt: '2026-10-13T14:53:22.397Z',
  traceId: null,
  expiresAt: null,
  purgeDeletionDate: null,
  payload: { id: 'abc' },
  payloadRevision: 3,
  payloadIsPlainJson: true,
  record: null,
  history: []
}

const failedAgain: EventDetail = {
  ...resubmitted,
  status: 'DEAD_LETTER',
  statusLabel: 'Dead letter',
  statusRole: 'error',
  attempts: '5/5',
  purgeDeletionDate: '2027-02-02T00:00:00.000Z'
}

let server: Server

beforeAll(async () => {
  server = await createServer()
  await server.register([devOps])
  await server.initialize()
})

beforeEach(() => {
  vi.resetModules()
  vi.mocked(shellCatalogue).mockReturnValue(fullCatalogue)
  vi.mocked(redriveEvent).mockResolvedValue(undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

afterAll(async () => {
  await server.stop()
})

const get = async (url: string, cookie = '') =>
  (
    await server.inject({
      method: 'GET',
      url,
      headers: { cookie },
      auth: { strategy: 'session', credentials }
    })
  ).payload

/** The page a redrive returns, read while the event is `onPage`, put in the document. */
const arrive = async (onPage: EventDetail) => {
  vi.mocked(findEvent).mockResolvedValue(onPage)

  const posted = await server.inject({
    method: 'POST',
    url: `${path}/redrive`,
    headers: { 'sec-fetch-site': 'same-origin' },
    auth: { strategy: 'session', credentials }
  })
  const page = await get(
    posted.headers.location as string,
    String(posted.headers['set-cookie']).split(';')[0]
  )
  const template = document.createElement('template')
  template.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(page)?.[1] ?? ''
  document.body.replaceChildren(template.content)
}

const click = (element: Element | null | undefined) =>
  element?.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true })
  )

const dialog = (id: string) => document.getElementById(id) as HTMLDialogElement

test('the script shows the waiting banner before the components’ setup, so focus lands on it and it is read once', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 502 }))
  )

  await arrive(resubmitted)

  const banner = document.getElementById('event-banner')
  const focus = HTMLElement.prototype.focus
  const focusedWhileHidden: boolean[] = []
  vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
    this: HTMLElement,
    options?: FocusOptions
  ) {
    if (this === banner) focusedWhileHidden.push(this.hidden === true)
    focus.call(this, options)
  })

  await import('./event-watch.ts')
  await import('../views/components/index.ts')

  expect(focusedWhileHidden).toStrictEqual([false])
  expect(document.activeElement).toBe(banner)
  expect(banner?.hasAttribute('aria-busy')).toBe(false)
})

test('a result swapped in works as the page did: it waits for an open dialog, and its dialogs, count and banner are set up', async () => {
  await arrive(failedAgain)
  vi.mocked(findEvent).mockResolvedValue(failedAgain)
  const result = await get(`${path}/result`)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (href: string) =>
      href.endsWith('/status')
        ? Response.json({ settled: true, failed: 5, allowed: 5 })
        : new Response(result)
    )
  )
  vi.useFakeTimers()
  await import('./event-watch.ts')
  await import('../views/components/index.ts')
  await vi.advanceTimersByTimeAsync(0)

  click(document.getElementById('event-purge'))
  const opened = dialog('purge-dialog')

  expect(opened.open).toBe(true)

  await vi.advanceTimersByTimeAsync(2000)

  expect(document.querySelector('.gpa-alert-title')?.textContent).toBe(
    'Redriven.'
  )

  click(opened.querySelector('[data-gpa-close]'))
  await vi.advanceTimersByTimeAsync(1000)

  expect(document.querySelector('.gpa-alert-title')?.textContent).toBe(
    'Failed again.'
  )
  expect(opened.isConnected).toBe(false)
  expect(document.activeElement).toBe(document.getElementById('event-purge'))

  click(document.getElementById('event-redrive'))

  expect(dialog('redrive-dialog').open).toBe(true)

  click(dialog('redrive-dialog').querySelector('[data-gpa-close]'))
  await vi.advanceTimersByTimeAsync(1000)
  click(document.getElementById('event-purge'))

  expect(dialog('purge-dialog').open).toBe(true)

  const note = document.getElementById('purge-note') as HTMLTextAreaElement
  note.value = 'Duplicate'
  note.dispatchEvent(new Event('input', { bubbles: true }))

  expect(
    document.querySelector('[data-gpa-count-for="purge-note"]')?.textContent
  ).toBe('9 / 500')

  click(document.querySelector('#event-banner gpa-dismiss button'))

  expect(document.getElementById('event-banner')).toBeNull()
})
