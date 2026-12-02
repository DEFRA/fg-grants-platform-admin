import type { EventDetail, EventHistoryEntry } from './get-event.use-case.ts'

type HistoryKind = EventHistoryEntry['kind']

export type HistoryEntryOf<K extends HistoryKind> = Extract<
  EventHistoryEntry,
  { kind: K }
>

/** Null where the history has no such entry. */
export const newestEntry = <K extends HistoryKind>(
  history: EventHistoryEntry[],
  kind: K
): HistoryEntryOf<K> | null =>
  history.find((entry): entry is HistoryEntryOf<K> => entry.kind === kind) ??
  null

export interface EventState {
  deadLetter: boolean
  purged: boolean
  /** GAS's gate: a dead letter, or a purged event unless its purge is final, is redriven or edited on asking. */
  redrivable: boolean
  /** GAS's gate: a dead letter it gives a deletion date for. */
  purgeable: boolean
}

export const isCompletedStatus = (status: string): boolean =>
  status === 'COMPLETED'

/** Queued or being processed: on its way to completing, with no failed attempt yet. */
export const isInFlightStatus = (status: string): boolean =>
  status === 'PUBLISHED' || status === 'PROCESSING'

const isDeadLetterStatus = (status: string): boolean => status === 'DEAD_LETTER'

const isPurgedStatus = (status: string): boolean => status === 'PURGED'

export type SettledOutcome = 'delivered' | 'failed' | 'purged'

/** What a redrive came to: delivered, or a dead letter again, which someone may since have purged. Null while it is on its way. */
export const redriveOutcomeOf = (status: string): SettledOutcome | null => {
  if (isCompletedStatus(status)) {
    return 'delivered'
  }

  if (isDeadLetterStatus(status)) {
    return 'failed'
  }

  return isPurgedStatus(status) ? 'purged' : null
}

type PurgeableEvent = EventDetail & { purgeDeletionDate: string }

export const isPurgeable = (event: EventDetail): event is PurgeableEvent =>
  isDeadLetterStatus(event.status) && event.purgeDeletionDate !== null

export const toEventState = (event: EventDetail): EventState => {
  const deadLetter = isDeadLetterStatus(event.status)
  const purged = isPurgedStatus(event.status)

  return {
    deadLetter,
    purged,
    redrivable: deadLetter || (purged && !event.purgeIsFinal),
    purgeable: isPurgeable(event)
  }
}
