import Boom from '@hapi/boom'
import type { Server } from '@hapi/hapi'
import { load } from 'cheerio'

import { getFromGas, putToGas } from '../../common/gas.ts'
import { currentGasActor } from '../../common/gas-actor.ts'
import { createServer } from '../../server/index.ts'
import { grantOps } from '../index.ts'

const sameOrigin = { 'sec-fetch-site': 'same-origin' }

vi.mock(import('../../common/gas.ts'), async (original) => ({
  ...(await original()),
  getFromGas: vi.fn(),
  putToGas: vi.fn()
}))

const url = '/grant-ops/grants/woodland/admin'
const settingsUrl = `${url}/settings`
const auth = {
  strategy: 'session',
  credentials: {
    user: { name: 'Ada Lovelace', id: 'operator-1' },
    scope: ['FCP.GrantApplicationsAdmin']
  }
}
const allowList = {
  sbi: {
    key: 'sbi',
    label: 'Single Business Identifiers (SBIs)',
    value: '900000002',
    hint: 'One per line. 1 listed.'
  },
  crn: {
    key: 'crn',
    label: 'Customer Reference Numbers (CRNs)',
    value: '',
    hint: 'One per line. 0 listed.'
  },
  errorSummary: [],
  revision: 5
}
let server: Server
let open: boolean
let revision: number
beforeAll(async () => {
  server = await createServer()
  await server.register(grantOps)
  await server.initialize()
})
beforeEach(() => {
  open = false
  revision = 5
  vi.mocked(getFromGas).mockImplementation(async (path) =>
    path.endsWith('/settings')
      ? { grantCode: 'woodland', open, revision, windows: [] }
      : { ...allowList, revision }
  )
  vi.mocked(putToGas).mockImplementation(async (_path, options) => {
    open = (options?.payload as { open: boolean }).open
    revision += 1
    return { grantCode: 'woodland', open, revision, windows: [] }
  })
})
afterAll(async () => server.stop())

const get = (cookie?: string) =>
  server.inject({
    method: 'GET',
    url,
    auth,
    ...(cookie && { headers: { cookie } })
  })
const post = (payload: object) =>
  server.inject({
    method: 'POST',
    url: settingsUrl,
    auth,
    payload,
    headers: sameOrigin
  })

describe('Grant setup', () => {
  test('shows the saved closed state using GOV.UK radios and Save changes', async () => {
    const response = await get()
    const $ = load(response.payload)
    expect(response.statusCode).toBe(200)
    expect($('#grant-setup legend').text()).toContain(
      'Is this grant open or closed?'
    )
    expect(
      $('#grant-setup input[value="closed"]').attr('checked')
    ).toBeDefined()
    expect(
      $('#grant-setup input[value="open"]').attr('checked')
    ).toBeUndefined()
    expect($('#grant-setup button[type="submit"]').text().trim()).toBe(
      'Save changes'
    )
    expect($('#grant-setup input[name="revision"]').val()).toBe('5')
    expect($('#who-can-apply input[name="revision"]').val()).toBe('5')
    expect($('title').text()).toContain('Grant setup')
  })
  test('saves the selection as the signed-in operator and returns to Grant setup', async () => {
    let actor = {}
    vi.mocked(putToGas).mockImplementation(async (_path, options) => {
      actor = currentGasActor()
      open = (options?.payload as { open: boolean }).open
      revision += 1
      return { grantCode: 'woodland', open, revision, windows: [] }
    })
    const response = await post({ status: 'open' })
    expect(response.statusCode).toBe(303)
    expect(response.headers.location).toBe(url)
    expect(actor).toMatchObject({ name: 'Ada Lovelace', id: 'operator-1' })
    const cookie = (
      response.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0]
    const page = await get(cookie)
    const $ = load(page.payload)
    expect($('#grant-setup input[value="open"]').attr('checked')).toBeDefined()
    expect($('.govuk-notification-banner').text()).toContain(
      'Grant setup saved'
    )
    expect($('.govuk-tabs').attr('data-active-tab')).toBe('grant-setup')
  })

  test('shows an accessible error for a missing selection without saving', async () => {
    const response = await post({})
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('.govuk-error-summary a').attr('href')).toBe('#grant-status')
    expect($('#grant-setup .govuk-error-message').text()).toContain(
      'Select whether the grant is open or closed'
    )
    expect(putToGas).not.toHaveBeenCalled()
  })

  test('keeps the selected state and shows an accessible error when GAS refuses the save', async () => {
    vi.mocked(putToGas).mockRejectedValue(Boom.badRequest())
    const response = await post({ status: 'open' })
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('#grant-setup input[value="open"]').attr('checked')).toBeDefined()
    expect($('.govuk-error-summary').text()).toContain(
      'There was a problem saving your changes. Reload the page and try again'
    )
    expect($('.govuk-notification-banner')).toHaveLength(0)
  })
  test('explains that the roles could not be determined when the role lookup fails on save', async () => {
    const error = Boom.serverUnavailable()
    error.output.payload.errorCode = 'CASEWORKING_ROLES_UNAVAILABLE'
    vi.mocked(putToGas).mockRejectedValue(error)
    const response = await post({ status: 'closed', revision: '5' })
    expect(response.statusCode).toBe(503)
    expect(response.payload).toContain(
      'Caseworking roles could not be determined'
    )
    expect(response.payload).not.toContain('Your changes have not been saved.')
  })
  test('preserves a GAS 404 refusal without showing success', async () => {
    vi.mocked(putToGas).mockRejectedValue(Boom.notFound())
    const response = await post({ status: 'open', revision: '5' })
    expect(response.statusCode).toBe(404)
    expect(response.payload).not.toContain('Grant setup saved')
  })
  test.each([
    ['Grant setup', () => post({ status: 'open', revision: '5' })],
    [
      'Who can apply',
      () =>
        server.inject({
          method: 'POST',
          url,
          auth,
          payload: { sbi: '', crn: '', revision: '5' },
          headers: sameOrigin
        })
    ]
  ])(
    'tells the admin they lack permission on a %s save',
    async (_page, save) => {
      vi.mocked(putToGas).mockRejectedValue(
        Object.assign(Boom.forbidden(), {
          data: { payload: { errorCode: 'GRANT_ADMIN_ACCESS_DENIED' } }
        })
      )
      const response = await save()
      expect(response.statusCode).toBe(403)
      expect(response.payload).toContain(
        'You do not have permission to view this page'
      )
      expect(response.payload).not.toContain('Grant setup saved')
    }
  )
  test.each(['true', 'false', '', ['open'], { value: 'open' }])(
    'rejects invalid selection %j without saving',
    async (status) => {
      expect((await post({ status })).statusCode).toBe(400)
      expect(putToGas).not.toHaveBeenCalled()
    }
  )
  test('shows the current saved setting after an allow-list validation error', async () => {
    open = true
    vi.mocked(putToGas).mockRejectedValue(
      Object.assign(Boom.badRequest(), {
        data: {
          payload: {
            ...allowList,
            revision: 5,
            errorSummary: [
              {
                text: 'Invalid SBI',
                href: '#sbi',
                attributes: { 'data-error-line': 1 }
              }
            ]
          }
        }
      })
    )
    const response = await server.inject({
      method: 'POST',
      url,
      auth,
      payload: { sbi: 'bad', crn: '', revision: '5' },
      headers: sameOrigin
    })
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('#grant-setup input[value="open"]').attr('checked')).toBeDefined()
  })

  test.each([
    undefined,
    null,
    {},
    { grantCode: 'woodland', open: 'false', revision: 5, windows: [] },
    { grantCode: 'other', open: true, revision: 5, windows: [] },
    { grantCode: 'woodland', open: true, windows: [] },
    { grantCode: 'woodland', open: true, revision: '5', windows: [] },
    { grantCode: 'woodland', open: true, revision: 1.5, windows: [] },
    { grantCode: 'woodland', open: true, revision: -1, windows: [] }
  ])(
    'refuses an unreadable or wrong-grant settings response %j',
    async (settings) => {
      vi.mocked(getFromGas).mockImplementation(async (path) =>
        path.endsWith('/settings') ? settings : allowList
      )
      expect((await get()).statusCode).toBe(502)
    }
  )
  test('requires sign-in before changing grant settings', async () => {
    const response = await server.inject({
      method: 'POST',
      url: settingsUrl,
      payload: { status: 'open' }
    })
    expect(response.statusCode).toBe(302)
    expect(response.headers.location).toBe('/auth/login')
    expect(putToGas).not.toHaveBeenCalled()
  })
})

describe('Saving grant settings safely', () => {
  const gasRefusal = (statusCode: number, errorCode?: string) =>
    Object.assign(Boom.boomify(new Error('refused'), { statusCode }), {
      data: { payload: { message: 'refused', errorCode } }
    })
  const changed = () => gasRefusal(409, 'GRANT_SETTINGS_CHANGED')
  const cookieOf = (response: { headers: Record<string, unknown> }) =>
    (response.headers['set-cookie'] as unknown as string[])[0].split(';')[0]

  const postAllowList = (payload: object) =>
    server.inject({ method: 'POST', url, auth, payload, headers: sameOrigin })

  test('sends the revision the page was loaded with as a number', async () => {
    await post({ status: 'open', revision: '5' })
    expect(putToGas).toHaveBeenCalledWith(
      '/grant-admin/grants/woodland/settings',
      expect.objectContaining({ payload: { open: true, revision: 5 } })
    )
    expect(revision).toBe(6)
  })

  test('sends the allow-list revision as a number', async () => {
    vi.mocked(putToGas).mockResolvedValue({ ...allowList, revision: 6 })
    const response = await postAllowList({
      sbi: '900000002',
      crn: '',
      revision: '5'
    })
    expect(response.statusCode).toBe(303)
    expect(putToGas).toHaveBeenCalledWith(
      '/grant-admin/grants/woodland/allow-list',
      expect.objectContaining({
        payload: expect.objectContaining({ revision: 5 })
      })
    )
  })

  test.each([
    ['Grant setup', () => post({ status: 'open', revision: '5' })],
    [
      'Who can apply',
      () => postAllowList({ sbi: '900000002', crn: '', revision: '5' })
    ]
  ])(
    'redirects a stale %s save to Grant setup with a notice',
    async (_page, save) => {
      vi.mocked(putToGas).mockRejectedValue(changed())
      const response = await save()
      expect(response.statusCode).toBe(303)
      expect(response.headers.location).toBe(url)
      const page = load((await get(cookieOf(response))).payload)
      expect(page('[data-testid="settings-changed-notice"]').text()).toContain(
        "Someone else changed this grant's settings. Your changes have not been saved."
      )
      expect(page('.govuk-tabs').attr('data-active-tab')).toBe('grant-setup')
      expect(page('body').text()).not.toContain('Grant setup saved')
    }
  )

  test('shows no notice on a page loaded without a conflict', async () => {
    const $ = load((await get()).payload)
    expect($('[data-testid="settings-changed-notice"]')).toHaveLength(0)
  })

  test.each([
    ['missing', undefined],
    ['not a whole number', '1.5'],
    ['text', 'abc'],
    ['empty', '']
  ])('passes a %s revision on for GAS to refuse', async (_name, value) => {
    vi.mocked(putToGas).mockRejectedValue(gasRefusal(400))
    const response = await post({
      status: 'open',
      ...(value !== undefined && { revision: value })
    })
    const $ = load(response.payload)
    expect(response.statusCode).toBe(400)
    expect($('.govuk-error-summary').text()).toContain(
      'There was a problem saving your changes. Reload the page and try again'
    )
    expect(putToGas).toHaveBeenCalledTimes(1)
  })

  test.each([500, 502, 503, 504])(
    'shows the service problem page for a GAS %i without saving',
    async (statusCode) => {
      vi.mocked(putToGas).mockRejectedValue(
        Boom.boomify(new Error('GAS down'), { statusCode })
      )
      const response = await post({ status: 'open', revision: '5' })
      const $ = load(response.payload)
      expect(response.statusCode).toBe(500)
      expect($('h1').text()).toBe('Sorry, there is a problem with the service')
      expect($('main').text()).toContain('Your changes have not been saved.')
      expect($('main').text()).toContain('Try again later.')
      expect($('[data-testid="save-failed-back"]').attr('href')).toBe(url)
      expect($('[data-testid="save-failed-back"]').text()).toBe(
        'Go back to woodland'
      )
    }
  )

  test('names the grant in the link back when GAS knows its name', async () => {
    vi.mocked(getFromGas).mockImplementation(async (path) =>
      path === '/grant-admin/grants'
        ? {
            grantTypes: [{ code: 'woodland', name: 'Woodland Management Plan' }]
          }
        : { grantCode: 'woodland', open, revision, windows: [] }
    )
    vi.mocked(putToGas).mockRejectedValue(Boom.badGateway())
    const $ = load((await post({ status: 'open', revision: '5' })).payload)
    expect($('[data-testid="save-failed-back"]').text()).toBe(
      'Go back to Woodland Management Plan'
    )
  })

  test.each([
    [401, undefined],
    [400, 'SOME_CODE'],
    [409, 'SOME_OTHER_CONFLICT']
  ])(
    'keeps a GAS %i (%s) on the allow list page as an inline message',
    async (statusCode, errorCode) => {
      vi.mocked(putToGas).mockRejectedValue(gasRefusal(statusCode, errorCode))
      const response = await postAllowList({ sbi: '', crn: '', revision: '5' })
      expect(response.statusCode).toBe(400)
      expect(load(response.payload)('.govuk-error-summary').text()).toContain(
        'The allow list could not be saved. Check the entries and try again.'
      )
      expect(response.payload).not.toContain(
        'Sorry, there is a problem with the service'
      )
    }
  )

  test.each([
    [401, undefined],
    [400, 'SOME_CODE'],
    [409, 'SOME_OTHER_CONFLICT']
  ])(
    'keeps a GAS %i (%s) on Grant setup as an inline message',
    async (statusCode, errorCode) => {
      vi.mocked(putToGas).mockRejectedValue(gasRefusal(statusCode, errorCode))
      const response = await post({ status: 'open', revision: '5' })
      expect(response.statusCode).toBe(400)
      expect(load(response.payload)('.govuk-error-summary').text()).toContain(
        'Grant setup could not be saved. Try again.'
      )
      expect(response.payload).not.toContain(
        'Sorry, there is a problem with the service'
      )
    }
  )

  test('shows the service problem page when GAS gives no response', async () => {
    vi.mocked(putToGas).mockRejectedValue(new Error('connect ECONNREFUSED'))
    const response = await post({ status: 'open', revision: '5' })
    expect(response.statusCode).toBe(500)
    expect(response.payload).toContain(
      'Sorry, there is a problem with the service'
    )
  })

  test('logs a reference for a failed save without the submitted values', async () => {
    const error = vi.spyOn(server.logger, 'error')
    vi.mocked(putToGas).mockRejectedValue(new Error('GAS down'))
    await post({ status: 'open', revision: '5' })
    const [logged] = error.mock.calls.flat().map(String)
    expect(logged).toMatch(/reference \S+/)
    expect(logged).not.toContain('Ada Lovelace')
  })

  test('puts the revision back in both forms after a validation error', async () => {
    const $ = load((await post({ revision: '5' })).payload)
    expect($('#grant-setup input[name="revision"]').val()).toBe('5')
  })

  test('prevents double submits on both Save buttons', async () => {
    const $ = load((await get()).payload)
    expect($('form button[type="submit"]')).toHaveLength(2)
    $('form button[type="submit"]').each((_i, button) => {
      expect($(button).attr('data-prevent-double-click')).toBe('true')
    })
  })
})
