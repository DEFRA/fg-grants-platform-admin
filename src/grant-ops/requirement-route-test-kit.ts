import Boom from '@hapi/boom'
import { load } from 'cheerio'
import type { CheerioAPI } from 'cheerio'
import type { Server } from '@hapi/hapi'

import { createServer } from '../server/index.ts'
import { grantOps } from './index.ts'

export const requirementsUrl =
  '/grant-ops/grants/example-grant/applications/EGR-2026-00142/requirements'

export const requirementUrl = `${requirementsUrl}/requirement:2`

export const encodedRequirementUrl = `${requirementsUrl}/requirement%3A2`

export const credentials = {
  user: { name: 'Ada Lovelace' },
  scope: ['FCP.GrantApplicationsAdmin']
}

const sameOrigin = { 'sec-fetch-site': 'same-origin' }

export const gasError = (statusCode: number, payload?: object) =>
  Object.assign(Boom.boomify(new Error('Response Error'), { statusCode }), {
    data: { payload }
  })

export interface Answer {
  $: CheerioAPI
  statusCode: number
  location?: string
}

export interface RouteKit {
  server: Server
  get: (url: string) => Promise<Answer>
  post: (
    url: string,
    payload?: Record<string, string | string[]>
  ) => Promise<Answer>
  reset: () => void
}

export const createRouteKit = async (): Promise<RouteKit> => {
  const server = await createServer()
  await server.register([grantOps])
  await server.initialize()

  let cookie = ''

  const keep = (setCookie: string | string[] | undefined) => {
    const cookies = [setCookie ?? []].flat()

    if (cookies.length) {
      cookie = cookies.map((value) => value.split(';')[0]).join('; ')
    }
  }

  const send = async (
    method: 'GET' | 'POST',
    url: string,
    payload?: Record<string, string | string[]>
  ): Promise<Answer> => {
    const response = await server.inject({
      method,
      url,
      payload,
      auth: { strategy: 'session', credentials },
      headers: { ...sameOrigin, ...(cookie ? { cookie } : {}) }
    })

    keep(response.headers['set-cookie'])

    return {
      $: load(response.result as unknown as string),
      statusCode: response.statusCode,
      location: response.headers.location as string | undefined
    }
  }

  return {
    server,
    get: (url) => send('GET', url),
    post: (url, payload = {}) => send('POST', url, payload),
    reset: () => {
      cookie = ''
    }
  }
}

export const expectSummaryLinksResolve = ($: CheerioAPI) => {
  const hrefs = $('.govuk-error-summary__list a')
    .map((_index, link) => $(link).attr('href'))
    .get()

  expect(hrefs.length).toBeGreaterThan(0)
  hrefs.forEach((href) => {
    expect($(`[id="${href.slice(1)}"]`)).toHaveLength(1)
  })
}

export const textOf = ($: CheerioAPI, selector: string): string =>
  $(selector).text().replace(/\s+/g, ' ').trim()
