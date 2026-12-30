import Boom from '@hapi/boom'
import type { Server } from '@hapi/hapi'
import { load } from 'cheerio'

import { getFromGas, postToGas } from '../../common/gas.ts'
import { currentGasActor } from '../../common/gas-actor.ts'
import { createServer } from '../../server/index.ts'
import { grantOps } from '../index.ts'

vi.mock(import('../../common/gas.ts'), async (original) => ({
  ...(await original()),
  getFromGas: vi.fn(),
  postToGas: vi.fn()
}))

const adminUrl = '/grant-ops/grants/woodland/admin'
const url = `${adminUrl}/windows/new`
const gasPath = '/grant-admin/grants/woodland/windows'
const auth = {
  strategy: 'session',
  credentials: {
    user: { name: 'Ada Lovelace', id: 'operator-1' },
    scope: ['FCP.GrantApplicationsAdmin']
  }
}
const typed = {
  name: 'Round 3',
  opensAt: '2027-07-01T09:00',
  closesAt: '2027-08-01T09:00',
  revision: '5'
}
let server: Server
let windows: unknown[]

beforeAll(async () => {
  server = await createServer()
  await server.register(grantOps)
  await server.initialize()
})
beforeEach(() => {
  windows = []
  vi.mocked(getFromGas).mockImplementation(async (path) =>
    path.endsWith('/settings')
      ? { grantCode: 'woodland', open: false, revision: 5, windows }
      : { grantTypes: [{ code: 'woodland', name: 'Woodland Management Plan' }] }
  )
  vi.mocked(postToGas).mockResolvedValue({
    grantCode: 'woodland',
    open: false,
    revision: 6,
    windows: []
  })
})
afterAll(async () => server.stop())

const get = (target = url, cookie?: string) =>
  server.inject({
    method: 'GET',
    url: target,
    auth,
    ...(cookie && { headers: { cookie } })
  })
const post = (payload: object) =>
  server.inject({
    method: 'POST',
    url,
    auth,
    payload,
    headers: { 'sec-fetch-site': 'same-origin' }
  })
const cookieOf = (response: { headers: Record<string, unknown> }) =>
  (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0]
const gasRefusal = (
  statusCode: number,
  errorCode?: string,
  extra: object = {}
) =>
  Object.assign(Boom.boomify(new Error('refused'), { statusCode }), {
    data: { payload: { message: 'refused', errorCode, ...extra } }
  })
const invalid = (details: object) =>
  gasRefusal(400, 'GRANT_WINDOW_VALIDATION_FAILED', { details })

describe('viewAddWindowRoute', () => {
  test('renders the form with the revision it was loaded at', async () => {
    const response = await get()
    const $ = load(response.payload)
    expect(response.statusCode).toBe(200)
    expect($('title').text()).toContain('Add a window')
    expect($('.govuk-caption-l').text()).toBe('Grant code woodland')
    expect($('h1').text()).toBe('Add a window')
    expect(
      $('label.govuk-label--m')
        .map((_i, l) => $(l).text().trim())
        .get()
    ).toStrictEqual([
      'Window name',
      'When does it open?',
      'When does it close?'
    ])
    expect($('main').text()).toContain(
      'It cannot overlap with any other window for this grant.'
    )
    expect($('#name-hint').text().trim()).toBe(
      'Staff see this name. For example, Round 3 applications'
    )
    expect($('label[for="opensAt"]').text().trim()).toBe('When does it open?')
    expect($('label[for="closesAt"]').text().trim()).toBe('When does it close?')
    expect($('input[name="revision"]').val()).toBe('5')
    expect($('[data-testid="add-window-back"]').attr('href')).toBe(adminUrl)
    expect($('[data-testid="add-window-cancel"]').attr('href')).toBe(adminUrl)
    expect($('button[type="submit"]').text().trim()).toBe('Save window')
    expect($('button[type="submit"]').attr('data-prevent-double-click')).toBe(
      'true'
    )
  })

  test.each(['opensAt', 'closesAt'])(
    'sets %s up as a 15 minute datetime-local input with no hint, min or max',
    async (id) => {
      const $ = load((await get()).payload)
      const input = $(`#${id}`)
      expect(input.attr('type')).toBe('datetime-local')
      expect(input.attr('step')).toBe('900')
      expect(input.attr('min')).toBeUndefined()
      expect(input.attr('max')).toBeUndefined()
      expect($(`#${id}-hint`)).toHaveLength(0)
    }
  )

  test('refuses the page without the admin role', async () => {
    vi.mocked(getFromGas).mockRejectedValue(gasRefusal(403))
    const response = await get()
    expect(response.statusCode).toBe(403)
  })
})

describe('addWindowRoute', () => {
  test('saves in UTC as the signed-in operator and returns to Grant setup', async () => {
    let actor = {}
    vi.mocked(postToGas).mockImplementation(async () => {
      actor = currentGasActor()

      return { grantCode: 'woodland', open: false, revision: 6, windows: [] }
    })
    const response = await post({ ...typed, name: '  Round   3  ' })
    expect(response.statusCode).toBe(303)
    expect(response.headers.location).toBe(adminUrl)
    expect(postToGas).toHaveBeenCalledWith(gasPath, {
      payload: {
        name: 'Round 3',
        opensAt: '2027-07-01T08:00:00Z',
        closesAt: '2027-08-01T08:00:00Z',
        revision: 5
      }
    })
    expect(actor).toMatchObject({ name: 'Ada Lovelace', id: 'operator-1' })
    const $ = load((await get(adminUrl, cookieOf(response))).payload)
    expect($('.govuk-notification-banner').text()).toContain(
      'Round 3 window added'
    )
    expect($('.govuk-tabs').attr('data-active-tab')).toBe('grant-setup')
  })

  test('shows the new window in the table as Upcoming, in UK time', async () => {
    windows = [
      {
        id: 'a1b2',
        name: 'Round 3',
        opensAt: '2027-07-01T08:00:00Z',
        closesAt: '2027-08-01T08:00:00Z',
        status: 'upcoming'
      }
    ]
    const $ = load((await get(adminUrl)).payload)
    const cells = $('[data-testid="windows-table"] tbody td')
      .map((_i, cell) => $(cell).text().trim())
      .get()
    expect(cells).toStrictEqual([
      'Round 3',
      '1 July 2027, 9am',
      '1 August 2027, 9am',
      'Upcoming',
      'Change Round 3 Remove Round 3'
    ])
    expect($('[data-testid="change-window-link"]').attr('href')).toBe(
      `${adminUrl}/windows/a1b2/change`
    )
    expect($('[data-testid="add-window-link"]').attr('href')).toBe(url)
    expect($('[data-testid="remove-window-link"]').attr('href')).toBe(
      `${adminUrl}/windows/a1b2/remove`
    )
    expect($('[data-testid="remove-window-link"]').text()).toBe(
      'Remove Round 3'
    )
  })

  test('says when a grant has no windows', async () => {
    const $ = load((await get(adminUrl)).payload)
    expect($('[data-testid="no-windows"]').text()).toContain(
      'No windows have been added'
    )
  })

  test.each([
    [{ name: '   ' }, '#name', 'Enter a window name'],
    [
      { name: 'x'.repeat(101) },
      '#name',
      'Window name must be 100 characters or less'
    ],
    [{ opensAt: '' }, '#opensAt', 'Enter the opening date and time'],
    [
      { opensAt: '2027-02-29T09:00' },
      '#opensAt',
      'Opening date and time must be real'
    ],
    [
      { opensAt: '2027-09-01T24:00' },
      '#opensAt',
      'Opening date and time must be real'
    ],
    [{ opensAt: '01/09/27' }, '#opensAt', 'Opening date and time must be real'],
    [
      { opensAt: '2027-09-01T09:00:30' },
      '#opensAt',
      'Opening date and time must be real'
    ],
    [{ closesAt: '' }, '#closesAt', 'Enter the closing date and time'],
    [{ closesAt: 'nope' }, '#closesAt', 'Closing date and time must be real']
  ])(
    'refuses %j in GrantOps without calling GAS',
    async (change, href, message) => {
      const values = { ...typed, ...change }
      const response = await post(values)
      const $ = load(response.payload)
      expect(response.statusCode).toBe(400)
      expect($('title').text()).toContain('Error: Add a window')
      expect($('.govuk-error-summary__title').text().trim()).toBe(
        'There is a problem'
      )
      expect($('.govuk-error-summary a').attr('href')).toBe(href)
      expect($('.govuk-error-summary a').text()).toBe(message)
      expect($(`${href}-error`).text()).toContain(message)
      expect($('#name').val()).toBe(values.name)
      expect($('#opensAt').val()).toBe(values.opensAt)
      expect($('#closesAt').val()).toBe(values.closesAt)
      expect(postToGas).not.toHaveBeenCalled()
    }
  )

  test.each([
    ['name', 'NAME_REQUIRED', 'Enter a window name'],
    [
      'name',
      'NAME_INVALID_CHARACTERS',
      'Window name must only include letters, numbers, spaces and punctuation'
    ],
    [
      'closesAt',
      'CLOSES_AT_NOT_AFTER_OPENS_AT',
      'Closing date and time must be after the opening date and time'
    ]
  ])('shows GAS %s %s as a GOV.UK message', async (field, code, message) => {
    vi.mocked(postToGas).mockRejectedValue(invalid({ [field]: [code] }))
    const response = await post(typed)
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('.govuk-error-summary a').attr('href')).toBe(`#${field}`)
    expect($(`#${field}-error`).text()).toContain(message)
    expect($('#name').val()).toBe('Round 3')
    expect($('#opensAt').val()).toBe('2027-07-01T09:00')
  })

  test.each([
    [
      'OPENS_INSIDE',
      '#opensAt-error',
      'Opening date and time must be 1 May 2027 at 12am or later, when Round 2 applications closes'
    ],
    [
      'CLOSES_INSIDE',
      '#closesAt-error',
      'Closing date and time must be 1 February 2027 at 9am or earlier, when Round 2 applications opens'
    ]
  ])('shows an %s overlap on its field', async (overlap, selector, message) => {
    vi.mocked(postToGas).mockRejectedValue(
      invalid({
        overlaps: [
          {
            windowId: 'a1b2',
            name: 'Round 2 applications',
            opensAt: '2027-02-01T09:00:00Z',
            closesAt: '2027-04-30T23:00:00Z',
            overlap
          }
        ]
      })
    )
    const $ = load((await post(typed)).payload)
    expect($(selector).text()).toContain(message)
    expect($('.govuk-error-summary').text()).toContain(message)
  })

  test('shows a window that covers another in the summary only, linking to the opening input', async () => {
    vi.mocked(postToGas).mockRejectedValue(
      invalid({
        overlaps: [
          {
            windowId: 'a1b2',
            name: 'Round 2 applications',
            opensAt: '2027-02-01T09:00:00Z',
            closesAt: '2027-04-30T23:00:00Z',
            overlap: 'COVERS'
          }
        ]
      })
    )
    const $ = load((await post(typed)).payload)
    expect($('.govuk-error-summary a').attr('href')).toBe('#opensAt')
    expect($('.govuk-error-summary a').text()).toBe(
      'This window overlaps Round 2 applications (opens 1 February 2027, 9am, closes 1 May 2027, 12am)'
    )
    expect($('.govuk-error-message')).toHaveLength(0)
  })

  test('shows names as plain text everywhere', async () => {
    const name = '<script>alert(1)</script>'
    const failed = await post({ ...typed, opensAt: '', name })
    expect(failed.payload).not.toContain(name)
    expect(failed.payload).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    const saved = await post({ ...typed, name })
    const page = (await get(adminUrl, cookieOf(saved))).payload
    expect(page).not.toContain(name)
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt; window added')
  })

  test('redirects a stale save to Grant setup with the notice, saving nothing', async () => {
    vi.mocked(postToGas).mockRejectedValue(
      gasRefusal(409, 'GRANT_SETTINGS_CHANGED')
    )
    const response = await post(typed)
    expect(response.statusCode).toBe(303)
    expect(response.headers.location).toBe(adminUrl)
    const $ = load((await get(adminUrl, cookieOf(response))).payload)
    expect($('[data-testid="settings-changed-notice"]').text()).toContain(
      "Someone else changed this grant's settings. Your changes have not been saved."
    )
    expect($('.govuk-notification-banner--success')).toHaveLength(0)
  })

  test('shows the no-permission page without the admin role', async () => {
    vi.mocked(postToGas).mockRejectedValue(gasRefusal(403))
    const response = await post(typed)
    expect(response.statusCode).toBe(403)
    expect(response.payload).toContain(
      'You do not have permission to view this page'
    )
  })

  test.each([undefined, '', '1.5', 'abc'])(
    'passes the revision %j on for GAS to refuse',
    async (revision) => {
      vi.mocked(postToGas).mockRejectedValue(gasRefusal(400))
      const { revision: _dropped, ...rest } = typed
      const response = await post({
        ...rest,
        ...(revision !== undefined && { revision })
      })
      const $ = load(response.payload)
      expect(response.statusCode).toBe(400)
      expect($('.govuk-error-summary').text()).toContain(
        'There was a problem saving your changes. Reload the page and try again'
      )
    }
  )

  test.each([500, 502, 503, 504])(
    'shows the service problem page for a GAS %i',
    async (statusCode) => {
      vi.mocked(postToGas).mockRejectedValue(
        Boom.boomify(new Error('GAS down'), { statusCode })
      )
      const response = await post(typed)
      const $ = load(response.payload)
      expect(response.statusCode).toBe(500)
      expect($('h1').text()).toBe('Sorry, there is a problem with the service')
      expect($('main').text()).toContain('Your changes have not been saved.')
    }
  )

  test('shows the service problem page when GAS gives no response', async () => {
    vi.mocked(postToGas).mockRejectedValue(new Error('ECONNREFUSED'))
    const response = await post(typed)
    expect(response.statusCode).toBe(500)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
  })

  test('keeps any other GAS refusal on the page as an inline message', async () => {
    vi.mocked(postToGas).mockRejectedValue(gasRefusal(409, 'SOMETHING_ELSE'))
    const response = await post(typed)
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('.govuk-error-summary').text()).toContain(
      'The window could not be saved'
    )
    expect($('#name').val()).toBe('Round 3')
  })

  test('refuses unknown fields', async () => {
    const response = await post({ ...typed, extra: 'x' })
    expect(response.statusCode).toBe(400)
    expect(postToGas).not.toHaveBeenCalled()
  })
})
