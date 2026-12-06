import type { Grouping, Show } from '../use-cases/get-requirements.use-case.ts'

export const groupings: Grouping[] = ['category', 'subject']

export const shows: Show[] = [
  'all',
  'incomplete',
  'tailored',
  'added',
  'removed'
]

export interface RequirementsView {
  grouping: Grouping
  show: Show
}

const defaultView: RequirementsView = {
  grouping: 'category',
  show: 'all'
}

export const requirementsViews: RequirementsView[] = groupings.flatMap(
  (grouping) => shows.map((show) => ({ grouping, show }))
)

const groupingPaths: Record<Grouping, string> = {
  category: '',
  subject: '/by-subject'
}

export const toViewPath = ({ grouping, show }: RequirementsView): string =>
  `${groupingPaths[grouping]}${show === 'all' ? '' : `/${show}`}`

export const toViewHref = (
  requirementsHref: string,
  view: RequirementsView
): string => `${requirementsHref}${toViewPath(view)}`

export type RequirementsViewKey = `requirementsView:${string}`

/** The view last looked at for one application, which Back, Cancel and every saved change return to. Across tabs, the last view wins. */
export const toViewSessionKey = (
  code: string,
  clientRef: string
): RequirementsViewKey => `requirementsView:${code}/${clientRef}`

const isGrouping = (value: unknown): value is Grouping =>
  groupings.includes(value as Grouping)

const isShow = (value: unknown): value is Show => shows.includes(value as Show)

export const toRememberedView = (stored: unknown): RequirementsView => {
  const { grouping, show } = (stored ?? {}) as Partial<RequirementsView>

  return isGrouping(grouping) && isShow(show) ? { grouping, show } : defaultView
}

export const isSameView = (a: RequirementsView, b: RequirementsView): boolean =>
  a.grouping === b.grouping && a.show === b.show

export const toRememberedViewHref = (
  requirementsHref: string,
  stored: unknown
): string => toViewHref(requirementsHref, toRememberedView(stored))
