import Boom from '@hapi/boom'
import type { Server } from '@hapi/hapi'
import { load } from 'cheerio'

import { getFromGas, putToGas } from '../../common/gas.ts'
import { currentGasActor } from '../../common/gas-actor.ts'
import { createServer } from '../../server/index.ts'
import { grantOps } from '../index.ts'

vi.mock(import('../../common/gas.ts'), async (original) => ({
  ...(await original()),
  getFromGas: vi.fn(),
  putToGas: vi.fn()
}))

const adminUrl = '/grant-ops/grants/woodland/admin'
const url = `${adminUrl}/windows/a1b2/change`
const gasWindowPath = '/grant-admin/grants/woodland/windows/a1b2'
const auth = {
  strategy: 'session',
  credentials: {
    user: { name: 'Ada Lovelace', id: 'operator-1' },
    scope: ['FCP.GrantApplicationsAdmin']
  }
}
const aWindow = {
  id: 'a1b2',
  name: 'Round 2B applications',
  opensAt: '2027-07-01T08:00:00Z',
  closesAt: '2027-09-30T23:00:00Z',
  status: 'upcoming'
}
const typed = {
  name: 'Round 2C applications',
  opensAt: '2027-07-01T10:00',
  closesAt: '2027-10-01T00:00',
  revision: '5'
}
let server: Server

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

beforeAll(async () => {
  server = await createServer()
  await server.register(grantOps)
  await server.initialize()
})
beforeEach(() => {
  vi.mocked(getFromGas).mockImplementation(async (path) => {
    if (path === gasWindowPath) {
      return { revision: 5, window: aWindow }
    }

    return path.endsWith('/settings')
      ? {
          grantCode: 'woodland',
          open: false,
          revision: 5,
          windows: [aWindow]
        }
      : { grantTypes: [{ code: 'woodland', name: 'Woodland Management Plan' }] }
  })
  vi.mocked(putToGas).mockResolvedValue({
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

describe('viewChangeWindowRoute', () => {
  test('fills the form with the window in UK time and the revision it was loaded at', async () => {
    const response = await get()
    const $ = load(response.payload)
    expect(response.statusCode).toBe(200)
    expect($('title').text()).toContain('Change Round 2B applications')
    expect($('.govuk-caption-l').text()).toBe('Grant code woodland')
    expect($('h1').text()).toBe('Change Round 2B applications')
    expect($('.govuk-tag').text().trim()).toBe('Upcoming')
    expect($('#name').val()).toBe('Round 2B applications')
    expect($('#opensAt').val()).toBe('2027-07-01T09:00')
    expect($('#closesAt').val()).toBe('2027-10-01T00:00')
    expect($('#opensAt').attr('type')).toBe('datetime-local')
    expect($('input[name="revision"]').val()).toBe('5')
    expect($('button[type="submit"]').text().trim()).toBe('Save changes')
    expect($('button[type="submit"]').attr('data-prevent-double-click')).toBe(
      'true'
    )
    expect($('[data-testid="change-window-back"]').attr('href')).toBe(adminUrl)
    expect($('[data-testid="change-window-cancel"]').attr('href')).toBe(
      adminUrl
    )
    expect($('.govuk-warning-text')).toHaveLength(0)
  })

  test('reads only the window from GAS, not the settings', async () => {
    await get()
    expect(
      vi
        .mocked(getFromGas)
        .mock.calls.some(([path]) => path.endsWith('/settings'))
    ).toBe(false)
  })

  test.each([
    ['upcoming', 'Upcoming'],
    ['open', 'Open'],
    ['ended', 'Ended']
  ])('opens a %s window, tagged %s', async (status, label) => {
    vi.mocked(getFromGas).mockResolvedValue({
      revision: 5,
      window: { ...aWindow, status }
    })
    const response = await get()
    expect(response.statusCode).toBe(200)
    expect(load(response.payload)('.govuk-tag').text().trim()).toBe(label)
  })

  test('says Page not found when the window has gone', async () => {
    vi.mocked(getFromGas).mockRejectedValue(gasRefusal(404))
    const response = await get()
    expect(response.statusCode).toBe(404)
    expect(response.payload).toContain('Page not found')
  })

  test('shows the no-permission page without the admin role', async () => {
    vi.mocked(getFromGas).mockRejectedValue(gasRefusal(403))
    const response = await get()
    expect(response.statusCode).toBe(403)
    expect(response.payload).toContain(
      'You do not have permission to view this page'
    )
  })

  test('shows names as plain text', async () => {
    const name = '<script>alert(1)</script>'
    vi.mocked(getFromGas).mockResolvedValue({
      revision: 5,
      window: { ...aWindow, name }
    })
    const { payload } = await get()
    expect(payload).not.toContain(name)
    expect(payload).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })
})

describe('changeWindowRoute', () => {
  test('saves in UTC as the signed-in operator and returns to Grant setup', async () => {
    let actor = {}
    vi.mocked(putToGas).mockImplementation(async () => {
      actor = currentGasActor()

      return { grantCode: 'woodland', open: false, revision: 6, windows: [] }
    })
    const response = await post(typed)
    expect(response.statusCode).toBe(303)
    expect(response.headers.location).toBe(adminUrl)
    expect(putToGas).toHaveBeenCalledWith(gasWindowPath, {
      payload: {
        name: 'Round 2C applications',
        opensAt: '2027-07-01T09:00:00Z',
        closesAt: '2027-09-30T23:00:00Z',
        revision: 5
      }
    })
    expect(actor).toMatchObject({ name: 'Ada Lovelace', id: 'operator-1' })
    const $ = load((await get(adminUrl, cookieOf(response))).payload)
    expect($('.govuk-notification-banner').text()).toContain(
      'Round 2C applications window updated'
    )
    expect($('.govuk-tabs').attr('data-active-tab')).toBe('grant-setup')
  })

  test('shows the banner name as plain text', async () => {
    const name = '<script>alert(1)</script>'
    const response = await post({ ...typed, name })
    const page = (await get(adminUrl, cookieOf(response))).payload
    expect(page).not.toContain(name)
    expect(page).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; window updated'
    )
  })

  test('refuses an unreadable form without calling GAS, keeping what was typed', async () => {
    const response = await post({
      ...typed,
      name: '  ',
      opensAt: '',
      closesAt: '2027-10-02T00:00'
    })
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('title').text()).toContain('Error: Change Round 2B applications')
    expect($('.govuk-error-summary').text()).toContain('Enter a window name')
    expect($('#name').val()).toBe('  ')
    expect($('#opensAt').val()).toBe('')
    expect($('#closesAt').val()).toBe('2027-10-02T00:00')
    expect(putToGas).not.toHaveBeenCalled()
  })

  test.each([
    ['name', 'NAME_REQUIRED', 'Enter a window name'],
    ['opensAt', 'OPENS_AT_INVALID', 'Opening date and time must be real'],
    [
      'closesAt',
      'CLOSES_AT_NOT_AFTER_OPENS_AT',
      'Closing date and time must be after the opening date and time'
    ]
  ])(
    'shows GAS %s %s as a GOV.UK message, keeping what was typed',
    async (field, errorCode, message) => {
      vi.mocked(putToGas).mockRejectedValue(invalid({ [field]: [errorCode] }))
      const response = await post({ ...typed, closesAt: '2027-10-02T00:00' })
      const $ = load(response.payload)
      expect(response.statusCode).toBe(400)
      expect($('.govuk-error-summary a').attr('href')).toBe(`#${field}`)
      expect($('.govuk-error-summary a').text()).toBe(message)
      expect($(`#${field}-error`).text()).toContain(message)
      expect($('#name').val()).toBe(typed.name)
      expect($('#opensAt').val()).toBe(typed.opensAt)
      expect($('#closesAt').val()).toBe('2027-10-02T00:00')
      expect($('h1').text()).toBe('Change Round 2B applications')
    }
  )

  test('shows an overlap GAS refused on the opening field', async () => {
    vi.mocked(putToGas).mockRejectedValue(
      invalid({
        overlaps: [
          {
            windowId: 'c3d4',
            name: 'Round 1 applications',
            opensAt: '2027-02-01T09:00:00Z',
            closesAt: '2027-07-15T23:00:00Z',
            overlap: 'OPENS_INSIDE'
          }
        ]
      })
    )
    const $ = load((await post(typed)).payload)
    expect($('#opensAt-error').text()).toContain(
      'Opening date and time must be 16 July 2027 at 12am or later, when Round 1 applications closes'
    )
  })

  test('redirects a stale save to Grant setup with the notice, saving nothing', async () => {
    vi.mocked(putToGas).mockRejectedValue(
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
    vi.mocked(putToGas).mockRejectedValue(gasRefusal(403))
    const response = await post(typed)
    expect(response.statusCode).toBe(403)
    expect(response.payload).toContain(
      'You do not have permission to view this page'
    )
  })

  test('says Page not found when GAS no longer has the window', async () => {
    vi.mocked(putToGas).mockRejectedValue(gasRefusal(404))
    vi.mocked(getFromGas).mockRejectedValue(gasRefusal(404))
    const response = await post(typed)
    expect(response.statusCode).toBe(404)
    expect(response.payload).toContain('Page not found')
  })

  test.each([undefined, '', '1.5', 'abc'])(
    'passes the revision %j on for GAS to refuse',
    async (revision) => {
      vi.mocked(putToGas).mockRejectedValue(gasRefusal(400))
      const { revision: _dropped, ...rest } = typed
      const response = await post({
        ...rest,
        ...(revision !== undefined && { revision })
      })
      const $ = load(response.payload)
      expect(putToGas).toHaveBeenCalledWith(gasWindowPath, {
        payload: {
          name: 'Round 2C applications',
          opensAt: '2027-07-01T09:00:00Z',
          closesAt: '2027-09-30T23:00:00Z',
          revision
        }
      })
      expect(response.statusCode).toBe(400)
      expect($('.govuk-error-summary').text()).toContain(
        'There was a problem saving your changes. Reload the page and try again'
      )
    }
  )

  test.each([500, 502, 503, 504])(
    'shows the service problem page for a GAS %i',
    async (statusCode) => {
      vi.mocked(putToGas).mockRejectedValue(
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
    vi.mocked(putToGas).mockRejectedValue(new Error('ECONNREFUSED'))
    const response = await post(typed)
    expect(response.statusCode).toBe(500)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
  })

  test('refuses unknown fields without calling GAS', async () => {
    const response = await post({ ...typed, extra: 'x' })
    expect(response.statusCode).toBe(400)
    expect(putToGas).not.toHaveBeenCalled()
  })
})
