import type { EventDetail, EventHistoryEntry } from './get-event.use-case.ts'
import { newestEntry, redriveOutcomeOf, toEventState } from './event-state.ts'

const redrive: EventHistoryEntry = {
  kind: 'redriven',
  at: '2026-06-16T11:00:00.000Z',
  by: 'Ada'
}

const event = (overrides: Partial<EventDetail> = {}): EventDetail => ({
  eventId: '3f2c1a0e-1111-2222-3333-444455556666',
  eventType: 'CaseStatusUpdated',
  status: 'FAILED',
  statusLabel: 'Failed',
  statusRole: 'warning',
  createdAt: '2026-06-16T10:00:00.000Z',
  attempts: '1/5',
  payload: {},
  traceId: null,
  expiresAt: null,
  purgeDeletionDate: null,
  payloadRevision: 0,
  payloadIsPlainJson: true,
  record: null,
  history: [],
  ...overrides
})

describe('toEventState', () => {
  test.each([
    [
      'a completed event',
      event({ status: 'COMPLETED' }),
      { deadLetter: false, purged: false, redrivable: false, purgeable: false }
    ],
    [
      'a dead letter',
      event({
        status: 'DEAD_LETTER',
        purgeDeletionDate: '2026-09-14T00:00:00.000Z'
      }),
      { deadLetter: true, purged: false, redrivable: true, purgeable: true }
    ],
    [
      'a purged dead letter',
      event({ status: 'PURGED' }),
      { deadLetter: false, purged: true, redrivable: true, purgeable: false }
    ],
    [
      'a purged dead letter whose purge is final',
      event({ status: 'PURGED', purgeIsFinal: true }),
      { deadLetter: false, purged: true, redrivable: false, purgeable: false }
    ],
    [
      'a dead letter whose purge will be final',
      event({ status: 'DEAD_LETTER', purgeIsFinal: true }),
      { deadLetter: true, purged: false, redrivable: true, purgeable: false }
    ],
    [
      'an event still being retried',
      event(),
      { deadLetter: false, purged: false, redrivable: false, purgeable: false }
    ]
  ])('reads %s', (_name, detail, state) => {
    expect(toEventState(detail)).toEqual(state)
  })
})

describe('the purge gate', () => {
  test.each([
    ['a deletion date', '2026-09-14T00:00:00.000Z', true],
    ['no deletion date', null, false]
  ])('a dead letter with %s is purgeable: %s', (_name, date, purgeable) => {
    expect(
      toEventState(event({ status: 'DEAD_LETTER', purgeDeletionDate: date }))
        .purgeable
    ).toBe(purgeable)
  })
})

describe('newestEntry', () => {
  test('the first entry of the kind, as history is newest first; null with none', () => {
    const earlier: EventHistoryEntry = {
      kind: 'redriven',
      at: '2026-06-16T10:30:00.000Z',
      by: 'Grace'
    }
    const redriven = event({
      history: [
        { kind: 'dead-lettered', at: '2026-06-16T11:10:00.000Z' },
        redrive,
        earlier
      ]
    })

    expect(newestEntry(redriven.history, 'redriven')).toBe(redrive)
    expect(newestEntry(redriven.history, 'purged')).toBeNull()
  })

  test('the first served, not the latest dated: times can run backwards between pods', () => {
    const grace: EventHistoryEntry = {
      kind: 'redriven',
      at: '2026-06-16T11:00:00.050Z',
      by: 'Grace'
    }
    const ada: EventHistoryEntry = {
      kind: 'redriven',
      at: '2026-06-16T11:00:00.100Z',
      by: 'Ada'
    }

    expect(newestEntry([grace, ada], 'redriven')).toBe(grace)
  })
})

test('a redrive comes to delivered, a dead letter again, or one purged since; anything else is on its way', () => {
  expect(
    ['COMPLETED', 'DEAD_LETTER', 'PURGED'].map(redriveOutcomeOf)
  ).toStrictEqual(['delivered', 'failed', 'purged'])
  expect(
    ['RESUBMITTED', 'PUBLISHED', 'PROCESSING', 'FAILED'].map(redriveOutcomeOf)
  ).toStrictEqual([null, null, null, null])
})
