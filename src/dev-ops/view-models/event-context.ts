import type {
  EventAttempt,
  EventDetail,
  EventKey,
  EventRecord
} from '../use-cases/get-event.use-case.ts'
import {
  applicationType,
  toApplicationHref
} from './applications-page.view-model.ts'
import { backKey } from './bucket-links.ts'
import { caseType, toCaseHref } from './cases-page.view-model.ts'
import { toEventHref } from './event-formats.ts'
import type { EventState } from '../use-cases/event-state.ts'
import { toFittingBack } from './record-filters.ts'
import { toTime } from './times.ts'
import type { TimeText, Times } from './times.ts'

export type EventTab = 'overview' | 'history'

/** What every part of the event page is drawn from. */
export interface EventContext {
  event: EventDetail
  key: EventKey
  state: EventState
  /** The attempts a redrive allows. */
  allowed: number
  times: Times
  /** GAS or CW: the service that owns the event. */
  service: string
  /** The page it was opened from, checked; empty for none. */
  from: string
  eventHref: string
  /** The tab the page is on, which its own links keep. */
  tab: EventTab
}

export const serviceNames: Record<EventKey['service'], string> = {
  gas: 'GAS',
  caseworking: 'CW'
}

const toParams = (from: string, tab: EventTab) =>
  new URLSearchParams({
    ...(from ? { [backKey]: toFittingBack(from) } : {}),
    ...(tab === 'history' ? { tab } : {})
  })

/** The event page's query: the page it goes back to, its tab unless the Overview, and at most one ask. */
export const toEventQuery = (
  from: string,
  tab: EventTab,
  extra?: [string, string]
): string => {
  const params = toParams(from, tab)

  if (extra) {
    params.set(...extra)
  }

  return params.size ? `?${params}` : ''
}

/** The event's own address, keeping the page it came from, its tab and, at most, one ask of the page. */
export const toSelfHref = (
  { key, from, tab }: Pick<EventContext, 'key' | 'from' | 'tab'>,
  extra?: [string, string]
): string => `${toEventHref(key)}${toEventQuery(from, tab, extra)}`

/** A time as the page writes it, in the person's zone. */
export const timeOf = (
  value: string,
  times: Times,
  format = toTime
): TimeText => format(new Date(value), times)

export const quoted = (note: string | null): string | null =>
  note ? `“${note}”` : null

const recordLinks: Record<
  EventRecord['kind'],
  { toHref: (record: EventRecord) => string; title: string }
> = {
  application: {
    toHref: ({ code, ref }) => toApplicationHref({ code, clientRef: ref }),
    title: applicationType.title
  },
  case: {
    toHref: ({ code, ref }) => toCaseHref({ workflowCode: code, caseRef: ref }),
    title: caseType.title
  }
}

interface RecordLink {
  title: string
  text: string
  href: string
}

/** The one record the event belongs to, as the service that stored it names it. */
export const toRecordLink = (record: EventRecord | null): RecordLink | null => {
  if (!record) {
    return null
  }

  const link = recordLinks[record.kind]

  return { title: link.title, text: record.ref, href: link.toHref(record) }
}

/** `Error: message`, as the service would log it; the one it has where the other is empty. */
const errorLine = ({
  name,
  message
}: Pick<EventAttempt, 'name' | 'message'>): string =>
  name && message ? `${name}: ${message}` : name || message

/** The error and its stack trace in one block: the stack's own first line is the error, else it is put first. */
export const toBlock = (
  attempt: Pick<EventAttempt, 'name' | 'message' | 'stack'>
): string => {
  const { stack, name } = attempt

  if (!stack) {
    return errorLine(attempt)
  }

  return stack.startsWith(name) ? stack : `${errorLine(attempt)}\n${stack}`
}
