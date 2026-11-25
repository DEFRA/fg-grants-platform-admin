import { getFromGas, postToGas } from '../../common/gas.ts'

/** Named by meaning: the tone a page draws the status in. */
export type BadgeRole = 'neutral' | 'info' | 'warning' | 'success' | 'error'

export type EventService = 'gas' | 'caseworking'
export type EventBox = 'inbox' | 'outbox'

export interface EventRow {
  service: EventService
  box: EventBox
  id: string
  eventId: string
  type: string
  status: string
  statusLabel: string
  statusRole: BadgeRole
  createdAt: string
  latency: string | null
  latencyTitle: string
}

export interface SourceError {
  hop: string
}

export interface EventAttempt {
  at: string
  name: string
  message: string
  stack: string | null
}

/** The one record an event belongs to, named by the service that stored the row. */
export interface EventRecord {
  kind: 'application' | 'case'
  code: string
  ref: string
}

export interface EventDetail {
  eventId: string
  status: string
  statusLabel: string
  statusRole: BadgeRole
  createdAt: string
  attempts: string
  /** The name stamped on the row, as its list shows it. */
  eventType: string
  payload: Record<string, unknown>
  traceId: string | null
  /** Only a row the database is scheduled to delete has one. */
  expiresAt: string | null
  /** Sent only on a dead letter the owning service is willing to purge, so its presence gates the Purge button. */
  purgeDeletionDate: string | null
  /** Sent only on an event that can't be redriven or edited once purged. */
  purgeIsFinal?: true
  payloadRevision: number
  /** False when a JSON round trip would change a stored value. */
  payloadIsPlainJson: boolean
  /** Sent only where the owning service has the record. */
  record: EventRecord | null
  /** Newest first, in the order things happened: compare entries by place, as pods' clocks can run backwards. */
  history: EventHistoryEntry[]
}

/** Around an edit; both null where the service didn't keep both. */
type PayloadImages =
  | { before: Record<string, unknown>; after: Record<string, unknown> }
  | { before: null; after: null }

/** One thing that happened to an event, as GAS tells it. */
export type EventHistoryEntry =
  | { kind: 'received' | 'delivered'; at: string }
  /** Null where the time of a death was never recorded. */
  | { kind: 'dead-lettered'; at: string | null }
  | ({ kind: 'attempt'; number: number } & EventAttempt)
  | {
      kind: 'purged'
      at: string
      by: string
      reasonCode: string
      note: string | null
    }
  | ({
      kind: 'payload-edited'
      at: string
      by: string
      note: string
    } & PayloadImages)
  | { kind: 'redriven'; at: string; by: string }

export interface EventKey {
  service: EventService
  box: EventBox
  id: string
}

const toEventKeyPath = ({ service, box, id }: EventKey): string =>
  `${encodeURIComponent(service)}/${encodeURIComponent(box)}/${encodeURIComponent(id)}`

const toPath = (key: EventKey): string =>
  `/grant-admin/events/${toEventKeyPath(key)}`

export const findEvent = async (key: EventKey): Promise<EventDetail> =>
  getFromGas<EventDetail>(toPath(key))

/** Where an event stands, without its payload: GAS reads no more and audits nothing. */
interface EventStatus {
  status: string
  /** A redrive resets the count, so these are the attempts since the last one. */
  attemptsSinceRedrive: number
  maxAttempts: number
}

export const findEventStatus = async (key: EventKey): Promise<EventStatus> =>
  getFromGas<EventStatus>(`${toPath(key)}/status`)

/** GAS answers an accepted redrive with 204 and no body. */
export const redriveEvent = async (
  key: EventKey,
  actor?: string
): Promise<void> => {
  await postToGas(`${toPath(key)}/redrive`, { actor })
}

export interface PurgeReason {
  reasonCode: string
  /** Empty where none was typed, which is only allowed for a coded reason. */
  note: string
}

/** An empty note is left out rather than sent as `""`: the backends type it as optional, and a blank note is no note. */
export const purgeEvent = async (
  key: EventKey,
  { reasonCode, note }: PurgeReason,
  actor?: string
): Promise<void> => {
  await postToGas(`${toPath(key)}/purge`, {
    payload: { reasonCode, ...(note === '' ? {} : { note }) },
    actor
  })
}

export interface PayloadEdit {
  payload: Record<string, unknown>
  /** Already normalised and trimmed. */
  note: string
  /** The revision the edit was made against, so a save over someone else's is refused. */
  revision: number
}

/** The redrive that followed a save GAS was asked to redrive; the save stands whatever it says. */
export type SaveRedrive =
  | { outcome: 'redriven' }
  | { outcome: 'conflict'; status: string | null; statusLabel: string | null }
  | { outcome: 'failed' }

export interface SavedPayload {
  payloadRevision: number
  /** Null when no redrive was asked for. */
  redrive: SaveRedrive | null
}

/** Save, or Save and redrive in one call: GAS redrives a save that landed. */
export const editPayload = async (
  key: EventKey,
  { payload, note, revision }: PayloadEdit,
  actor: string,
  redrive: boolean
): Promise<SavedPayload> =>
  postToGas<SavedPayload>(`${toPath(key)}/payload`, {
    payload: { payload, note, revision, redrive },
    actor
  })
