import type {
  EventDetail,
  EventHistoryEntry
} from '../use-cases/get-event.use-case.ts'
import {
  isEditedSinceRedrive,
  toEditorState,
  toReviewState
} from './payload-edit.ts'

const event = (overrides: Partial<EventDetail> = {}): EventDetail =>
  ({
    status: 'DEAD_LETTER',
    history: [],
    ...overrides
  }) as EventDetail

const edit: EventHistoryEntry = {
  kind: 'payload-edited',
  at: '2026-10-13T11:00:00.000Z',
  by: 'ada',
  note: 'n',
  before: null,
  after: null
}

const attempt: EventHistoryEntry = {
  kind: 'attempt',
  at: '2026-10-13T12:00:00.000Z',
  number: 2,
  name: 'Error',
  message: 'x',
  stack: null
}

describe('isEditedSinceRedrive', () => {
  test('an edit with no redrive since: not retried', () => {
    expect(isEditedSinceRedrive(event({ history: [edit, attempt] }))).toBe(true)
  })

  test('a redrive after the edit: retried', () => {
    const redriven = event({
      history: [
        { kind: 'redriven', at: '2026-10-13T11:05:00.000Z', by: 'ada' },
        edit
      ]
    })

    expect(isEditedSinceRedrive(redriven)).toBe(false)
  })

  test('two redrives whose times run backwards: the edit is weighed against Grace’s, the last appended', () => {
    const between = event({
      history: [
        { ...edit, at: '2026-10-13T11:05:00.075Z' },
        { kind: 'redriven', at: '2026-10-13T11:05:00.050Z', by: 'Grace' },
        { kind: 'redriven', at: '2026-10-13T11:05:00.100Z', by: 'Ada' }
      ]
    })

    expect(isEditedSinceRedrive(between)).toBe(true)
  })

  test('an edit, then a redrive, appended with times running backwards: retried', () => {
    const redriven = event({
      history: [
        { kind: 'redriven', at: '2026-10-13T11:05:00.050Z', by: 'Grace' },
        { ...edit, at: '2026-10-13T11:05:00.075Z' },
        { kind: 'redriven', at: '2026-10-13T11:05:00.100Z', by: 'Ada' }
      ]
    })

    expect(isEditedSinceRedrive(redriven)).toBe(false)
  })

  test('no edit', () => {
    expect(isEditedSinceRedrive(event({ history: [attempt] }))).toBe(false)
  })
})

describe('toEditorState', () => {
  test('two lines more than the text, up to 24', () => {
    const rowsOf = (text: string) =>
      toEditorState({
        step: 'edit',
        note: '',
        text,
        revision: 1,
        problem: null
      }).rows

    expect(rowsOf('{\n}')).toBe(4)
    expect(rowsOf('x\n'.repeat(40))).toBe(24)
  })

  test('JSON that can’t be read: where, and what to check', () => {
    expect(
      toEditorState({
        step: 'edit',
        note: '',
        text: '{',
        revision: 1,
        problem: {
          kind: 'unreadable',
          fault: { line: 1, column: 2, expected: 'a key' }
        }
      }).error
    ).toBe(
      'Couldn’t read the payload: expected a key (line 1). Check for a missing comma, quote or brace.'
    )
  })

  test('JSON that can’t be read: the line it stopped at is underlined', () => {
    expect(
      toEditorState({
        step: 'edit',
        note: '',
        text: '{\n  "a": 1,,\n}',
        revision: 1,
        problem: {
          kind: 'unreadable',
          fault: { line: 2, column: 10, expected: 'a key' }
        }
      }).errorLine
    ).toBe(2)
  })

  test.each([
    { kind: 'dollar-key', at: { line: 2, column: 3 } },
    { kind: 'not-an-object' },
    { kind: 'unchanged' },
    null
  ] as const)('no line underlined: %o', (problem) => {
    expect(
      toEditorState({ step: 'edit', note: '', text: '', revision: 1, problem })
        .errorLine
    ).toBeNull()
  })

  test.each([
    [
      { kind: 'dollar-key', at: { line: 2, column: 3 } },
      'Couldn’t use the payload: the key at line 2, column 3 starts with $, which can’t be saved.'
    ],
    [
      { kind: 'not-an-object' },
      'Couldn’t use the payload: it must be a JSON object, in braces.'
    ],
    [
      { kind: 'too-large' },
      'The payload is too large: it must be 256 KiB or smaller once formatted.'
    ]
  ] as const)('%o', (problem, error) => {
    expect(
      toEditorState({ step: 'edit', note: '', text: '', revision: 1, problem })
        .error
    ).toBe(error)
  })

  test('unchanged and stale are alerts, not field errors', () => {
    expect(
      toEditorState({
        step: 'edit',
        note: '',
        text: '',
        revision: 1,
        problem: { kind: 'unchanged' }
      })
    ).toEqual(
      expect.objectContaining({ error: null, unchanged: true, stale: false })
    )
    expect(
      toEditorState({
        step: 'edit',
        note: '',
        text: '',
        revision: 1,
        problem: { kind: 'stale' }
      })
    ).toEqual(expect.objectContaining({ error: null, stale: true }))
  })
})

describe('toReviewState', () => {
  test('a number too large to keep warns once per line', () => {
    expect(
      toReviewState({
        step: 'review',
        text: '{\n  "a": [12345678901234567890, 12345678901234567891]\n}',
        revision: 1,
        note: '',
        noteProblem: null
      }).roundedLines
    ).toEqual([2])
  })

  test.each([
    ['missing', 'Say why you’re changing the payload'],
    ['too-long', 'Shorten the note to 500 characters or fewer']
  ] as const)('a %s note says how to fix it', (noteProblem, error) => {
    expect(
      toReviewState({
        step: 'review',
        text: '{}',
        revision: 1,
        note: '',
        noteProblem
      }).noteError
    ).toBe(error)
  })
})
