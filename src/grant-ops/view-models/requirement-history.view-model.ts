import type {
  RequirementChangeAction,
  RequirementHistoryEntry,
  RequirementStatus,
  WordingSide
} from '../use-cases/get-requirements.use-case.ts'
import {
  formatTimestamp,
  incompleteWording
} from './requirement-format.view-model.ts'

export interface SummaryRow {
  key: { text: string }
  value: { text: string }
}

export interface HistoryEntry {
  heading: string
  when: string
  rows: SummaryRow[]
}

export interface RequirementHistory {
  latest: HistoryEntry[]
  older: { label: string; entries: HistoryEntry[] } | null
  originalText: string | null
}

export const statusTexts: Record<RequirementStatus, string> = {
  incomplete: 'Incomplete',
  removed: 'Removed',
  added: 'Added',
  tailored: 'Tailored',
  complete: 'Complete'
}

const changeNames: Record<RequirementChangeAction, string> = {
  edited: 'Changed',
  added: 'Added',
  removed: 'Removed',
  restored: 'Restored',
  split: 'Split'
}

const partNames: Partial<Record<RequirementChangeAction, string>> = {
  removed: 'Removed from',
  restored: 'Restored for'
}

export const textRow = (key: string, text: string): SummaryRow => ({
  key: { text: key },
  value: { text }
})

const sideText = ({ incomplete, text }: WordingSide): string =>
  incomplete ? incompleteWording : (text ?? '')

const latestShown = 3

const nowReadsRows = ({ after }: RequirementHistoryEntry['wording']) =>
  after ? [textRow('Now reads', sideText(after))] : []

const pageWordingRows: Record<
  RequirementChangeAction,
  (wording: RequirementHistoryEntry['wording']) => SummaryRow[]
> = {
  edited: (wording) =>
    wording.changed
      ? nowReadsRows(wording)
      : [textRow('Wording', 'Not changed')],
  split: (wording) =>
    wording.changed
      ? nowReadsRows(wording)
      : [textRow('Wording', 'Not changed')],
  added: nowReadsRows,
  removed: () => [],
  restored: () => []
}

const beforeRows = ({ before }: RequirementHistoryEntry['wording']) =>
  before ? [textRow('Before', sideText(before))] : []

const afterRows = ({ after }: RequirementHistoryEntry['wording']) =>
  after ? [textRow('After', sideText(after))] : []

const comparisonRows = (wording: RequirementHistoryEntry['wording']) =>
  wording.changed
    ? [...beforeRows(wording), ...afterRows(wording)]
    : [textRow('Wording', 'Not changed')]

const wordingRows: Record<
  RequirementChangeAction,
  (wording: RequirementHistoryEntry['wording']) => SummaryRow[]
> = {
  edited: comparisonRows,
  split: comparisonRows,
  added: afterRows,
  restored: afterRows,
  removed: beforeRows
}

export const toWordingRows = ({
  action,
  wording
}: RequirementHistoryEntry): SummaryRow[] => wordingRows[action](wording)

export const toReasonRows = ({
  note
}: RequirementHistoryEntry): SummaryRow[] =>
  note ? [textRow('Reason', note)] : []

export const toWhoWhenRows = ({
  actorName,
  at
}: RequirementHistoryEntry): SummaryRow[] => [
  textRow('Who', actorName),
  textRow('When', formatTimestamp(at))
]

export const toChangeName = ({
  action,
  subjectPlaces
}: RequirementHistoryEntry): string => {
  const partName = partNames[action]

  return partName && subjectPlaces
    ? `${partName} ${subjectPlaces}`
    : changeNames[action]
}

const toHistoryEntry = (entry: RequirementHistoryEntry): HistoryEntry => ({
  heading: `${toChangeName(entry)} by ${entry.actorName}`,
  when: formatTimestamp(entry.at),
  rows: [
    ...toReasonRows(entry),
    ...pageWordingRows[entry.action](entry.wording)
  ]
})

export const toHistory = ({
  history,
  originalText
}: {
  history: RequirementHistoryEntry[]
  originalText: string | null
}): RequirementHistory | null => {
  if (!history.length) {
    return null
  }

  const entries = history.map(toHistoryEntry)
  const older = entries.slice(latestShown)

  return {
    latest: entries.slice(0, latestShown),
    older: older.length
      ? {
          label: `Show ${older.length} older ${older.length === 1 ? 'change' : 'changes'}`,
          entries: older
        }
      : null,
    originalText
  }
}
