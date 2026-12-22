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
const url = `${adminUrl}/windows/a1b2/remove`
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
  opensAt: '2027-05-31T23:00:00Z',
  closesAt: '2027-09-30T23:00:00Z',
  status: 'upcoming'
}
const typed = { revision: '5', name: aWindow.name }
let server: Server

const gasRefusal = (
  statusCode: number,
  errorCode?: string,
  extra: object = {}
) =>
  Object.assign(Boom.boomify(new Error('refused'), { statusCode }), {
    data: { payload: { message: 'refused', errorCode, ...extra } }
  })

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

describe('viewRemoveWindowRoute', () => {
  test('asks for confirmation, showing the window in UK time', async () => {
    const response = await get()
    const $ = load(response.payload)
    expect(response.statusCode).toBe(200)
    expect($('title').text()).toContain(
      'Are you sure you want to remove Round 2B applications?'
    )
    expect($('h1').text()).toBe(
      'Are you sure you want to remove Round 2B applications?'
    )
    expect($('.govuk-caption-l').text()).toBe('Woodland Management Plan')
    const rows = $('.govuk-summary-list__row')
      .map((_i, row) => [
        [$(row).find('dt').text().trim(), $(row).find('dd').text().trim()]
      ])
      .get()
    expect(rows).toStrictEqual([
      ['Opens', '1 June 2027, 12am'],
      ['Closes', '1 October 2027, 12am'],
      ['Status', 'Upcoming']
    ])
    expect($('.govuk-warning-text').text()).toContain('You cannot undo this.')
    expect($('button[type="submit"]').text().trim()).toBe('Remove window')
    expect($('button[type="submit"]').hasClass('govuk-button--warning')).toBe(
      true
    )
    expect($('button[type="submit"]').attr('data-prevent-double-click')).toBe(
      'true'
    )
    expect($('input[name="revision"]').val()).toBe('5')
    expect($('[data-testid="remove-window-back"]').attr('href')).toBe(adminUrl)
    expect($('[data-testid="remove-window-cancel"]').attr('href')).toBe(
      adminUrl
    )
  })

  test('reads only the window from GAS, not the settings', async () => {
    await get()
    expect(vi.mocked(getFromGas).mock.calls.map(([path]) => path)).toEqual(
      expect.arrayContaining([gasWindowPath])
    )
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
  ])('shows a %s window as %s', async (status, label) => {
    vi.mocked(getFromGas).mockResolvedValue({
      revision: 5,
      window: { ...aWindow, status }
    })
    const $ = load((await get()).payload)
    expect($('.govuk-tag').text().trim()).toBe(label)
  })

  test('says Page not found when the window has gone', async () => {
    vi.mocked(getFromGas).mockRejectedValue(
      gasRefusal(404, 'GRANT_WINDOW_NOT_FOUND')
    )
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

describe('removeWindowRoute', () => {
  test('removes the window as the signed-in operator and returns to Grant setup', async () => {
    let actor = {}
    vi.mocked(postToGas).mockImplementation(async () => {
      actor = currentGasActor()

      return { grantCode: 'woodland', open: false, revision: 6, windows: [] }
    })
    const response = await post(typed)
    expect(response.statusCode).toBe(303)
    expect(response.headers.location).toBe(adminUrl)
    expect(postToGas).toHaveBeenCalledWith(`${gasWindowPath}/remove`, {
      payload: { revision: 5 }
    })
    expect(actor).toMatchObject({ name: 'Ada Lovelace', id: 'operator-1' })
    const $ = load((await get(adminUrl, cookieOf(response))).payload)
    expect($('.govuk-notification-banner').text()).toContain(
      'Round 2B applications window removed'
    )
    expect($('.govuk-tabs').attr('data-active-tab')).toBe('grant-setup')
  })

  test('shows the banner name as plain text', async () => {
    const name = '<script>alert(1)</script>'
    const response = await post({ revision: '5', name })
    const page = (await get(adminUrl, cookieOf(response))).payload
    expect(page).not.toContain(name)
    expect(page).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; window removed'
    )
  })

  test('redirects a stale confirmation to Grant setup with the notice, removing nothing', async () => {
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

  test('says Page not found when GAS no longer has the window', async () => {
    vi.mocked(postToGas).mockRejectedValue(
      gasRefusal(404, 'GRANT_WINDOW_NOT_FOUND')
    )
    const response = await post(typed)
    expect(response.statusCode).toBe(404)
    expect(response.payload).toContain('Page not found')
  })

  test.each([undefined, '', '1.5', 'abc'])(
    'passes the revision %j on for GAS to refuse',
    async (revision) => {
      vi.mocked(postToGas).mockRejectedValue(gasRefusal(400))
      const response = await post({
        name: aWindow.name,
        ...(revision !== undefined && { revision })
      })
      const $ = load(response.payload)
      expect(response.statusCode).toBe(400)
      expect($('.govuk-error-summary').text()).toContain(
        'There was a problem saving your changes. Reload the page and try again'
      )
      expect($('h1').text()).toContain('Round 2B applications')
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
      'The window could not be removed'
    )
  })

  test('refuses unknown fields without calling GAS', async () => {
    const response = await post({ ...typed, extra: 'x' })
    expect(response.statusCode).toBe(400)
    expect(postToGas).not.toHaveBeenCalled()
  })
})
