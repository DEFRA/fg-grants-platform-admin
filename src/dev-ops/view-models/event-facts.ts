import { newestEntry } from '../use-cases/event-state.ts'
import type { EventRecord } from '../use-cases/get-event.use-case.ts'
import { quoted, timeOf, toRecordLink } from './event-context.ts'
import type { EventContext } from './event-context.ts'
import { toTraceHref } from './event-formats.ts'
import { toPurgeReasonLabel } from './purge-form.ts'
import type { TimeText, Times } from './times.ts'

type FactValue =
  | { kind: 'text'; text: string }
  | { kind: 'time'; time: TimeText }
  | { kind: 'link'; text: string; href: string }
  | { kind: 'logs'; href: string }
  | {
      kind: 'byline'
      time: TimeText
      by: string
      /** Said after the name: the purge's reason. */
      after: string
      /** In quotes, under it. */
      note: string | null
    }

export interface Fact {
  label: string
  value: FactValue
}

type FactOf = (context: EventContext) => Fact | null

const time = (label: string, value: string, times: Times): Fact => ({
  label,
  value: { kind: 'time', time: timeOf(value, times) }
})

const queue: FactOf = ({ key }) => ({
  label: 'Queue',
  value: { kind: 'text', text: key.box === 'inbox' ? 'Inbox' : 'Outbox' }
})

const created: FactOf = ({ event, times }) =>
  time('Created', event.createdAt, times)

/** Opens the logs filtered to this trace, from the environment's logs address. */
const logs: FactOf = ({ event: { traceId, createdAt } }) =>
  traceId === null
    ? null
    : {
        label: 'Logs',
        value: { kind: 'logs', href: toTraceHref({ traceId, createdAt }) }
      }

const record = (value: EventRecord | null): Fact | null => {
  const link = toRecordLink(value)

  return link && { label: link.title, value: { kind: 'link', ...link } }
}

const deletion: FactOf = ({ event: { expiresAt }, times }) =>
  expiresAt === null ? null : time('Deletion date', expiresAt, times)

/** Only while the event is purged; a purge a redrive undid is in History. */
const purged: FactOf = ({ event, state, times }) => {
  const purge = newestEntry(event.history, 'purged')

  return state.purged && purge
    ? {
        label: 'Purged',
        value: {
          kind: 'byline',
          time: timeOf(purge.at, times),
          by: purge.by,
          after: `: ${toPurgeReasonLabel(purge.reasonCode)}`,
          note: quoted(purge.note)
        }
      }
    : null
}

/** In a fixed order; a fact with nothing to say is left out. */
export const toFacts = (context: EventContext): Fact[] =>
  [
    queue,
    created,
    deletion,
    purged,
    logs,
    ({ event }: EventContext) => record(event.record)
  ]
    .map((fact) => fact(context))
    .filter((fact): fact is Fact => fact !== null)
