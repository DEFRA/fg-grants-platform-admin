import type {
  RequirementChange,
  RequirementChangesPage as RequirementChangesAnswer
} from '../use-cases/get-requirements.use-case.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toRequirementHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'
import { plural } from './requirement-format.view-model.ts'
import type { SummaryRow } from './requirement-history.view-model.ts'
import {
  toChangeName,
  textRow,
  toReasonRows,
  toWhoWhenRows,
  toWordingRows
} from './requirement-history.view-model.ts'

export interface ChangeCard {
  title: { text: string }
  actions: {
    items: Array<{ href: string; text: string }>
  }
  rows: SummaryRow[]
}

export interface PaginationLink {
  href: string
}

export interface Pagination {
  previous: PaginationLink | null
  next: PaginationLink | null
  items: Array<{ number: number; href: string; current: boolean }>
}

export interface RequirementChangesPage extends RequirementsChrome {
  pageTitle: string
  heading: string
  backHref: string
  count: string | null
  cards: ChangeCard[]
  pagination: Pagination | null
}

const heading = 'Changes to these requirements'

const toCard = (
  base: string,
  { requirementId, name, appliesTo, entry }: RequirementChange
): ChangeCard => ({
  title: { text: name },
  actions: {
    items: [{ href: toRequirementHref(base, requirementId), text: 'View' }]
  },
  rows: [
    textRow('Change', toChangeName(entry)),
    ...toWhoWhenRows(entry),
    textRow('Applies to', appliesTo),
    ...toWordingRows(entry),
    ...toReasonRows(entry)
  ]
})

export const toChangesPageHref = (base: string, page: number): string =>
  page === 1 ? `${base}/changes` : `${base}/changes/${page}`

const toPagination = (
  base: string,
  page: number,
  pages: number
): Pagination | null =>
  pages > 1
    ? {
        previous: page > 1 ? { href: toChangesPageHref(base, page - 1) } : null,
        next: page < pages ? { href: toChangesPageHref(base, page + 1) } : null,
        items: Array.from({ length: pages }, (_, index) => ({
          number: index + 1,
          href: toChangesPageHref(base, index + 1),
          current: index + 1 === page
        }))
      }
    : null

export const toRequirementChangesPage = (
  code: string,
  clientRef: string,
  answer: RequirementChangesAnswer,
  backHref: string
): RequirementChangesPage => {
  const chrome = toRequirementsChrome(code, clientRef, answer)
  const { count, page, pageCount, changes } = answer

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(
      page > 1 ? `${heading} (page ${page} of ${pageCount})` : heading
    ),
    heading,
    backHref,
    count: count
      ? `${count} ${plural(count, 'change', 'changes')}, newest first.`
      : null,
    cards: changes.map((change) => toCard(chrome.requirementsHref, change)),
    pagination: toPagination(chrome.requirementsHref, page, pageCount)
  }
}
