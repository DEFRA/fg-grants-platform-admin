import type {
  RequirementRow,
  RequirementsGate,
  RequirementsOverview,
  Show
} from '../use-cases/get-requirements.use-case.ts'
import type { RequirementBanner } from './requirement-banners.view-model.ts'
import { capitalise, plural } from './requirement-format.view-model.ts'
import { statusTexts } from './requirement-history.view-model.ts'
import type { RequirementsChrome } from './requirements-chrome.view-model.ts'
import {
  toAddHref,
  toRequirementHref,
  toRequirementsChrome,
  toRequirementsPageTitle
} from './requirements-chrome.view-model.ts'
import type { RequirementsView } from './requirements-view.view-model.ts'
import { groupings, shows, toViewHref } from './requirements-view.view-model.ts'

export interface ViewChoice {
  text: string
  href: string | null
  current: boolean
}

export interface GateItem {
  text: string
  href: string
  detail: string
}

export interface Gate {
  heading: string
  items: GateItem[]
  seeAll: { text: string; href: string } | null
}

export interface TaskListItem {
  title: { text: string }
  href: string
  hint: { text: string }
  status: { text: string } | { tag: { text: string } }
}

export interface TaskGroup {
  heading: string
  items: TaskListItem[]
}

export interface RequirementsOverviewPage extends RequirementsChrome {
  pageTitle: string
  heading: string
  banner: RequirementBanner | null
  agreement: { number: string; status: string } | null
  viewOnly: boolean
  locked: string | null
  gate: Gate | null
  addHref: string | null
  groupBy: ViewChoice[]
  show: ViewChoice[]
  groups: TaskGroup[]
  empty: string | null
  changes: { text: string; href: string } | null
}

const whatItAppliesTo = 'what it applies to'

/** The subject grouping is named by the grant's noun for its subjects. */
const subjectGrouping = ({ subjectNoun }: RequirementsOverview) =>
  subjectNoun ? subjectNoun.one : whatItAppliesTo

const showTexts: Record<Show, string> = {
  all: 'All',
  incomplete: 'Incomplete',
  tailored: 'Tailored',
  added: 'Added',
  removed: 'Removed'
}

const emptyTexts: Record<Show, string | null> = {
  all: null,
  incomplete: 'No requirements are incomplete.',
  tailored: 'No requirements have been tailored.',
  added: 'No requirements have been added.',
  removed: 'No requirements have been removed.'
}

interface OverviewContext {
  overview: RequirementsOverview
  base: string
  view: RequirementsView
}

const toGroupByChoices = ({
  overview,
  base,
  view
}: OverviewContext): ViewChoice[] =>
  groupings.map((grouping) => {
    const current = grouping === view.grouping

    return {
      text:
        grouping === 'subject'
          ? capitalise(subjectGrouping(overview))
          : 'Category',
      href: current ? null : toViewHref(base, { ...view, grouping }),
      current
    }
  })

const toShowChoices = ({
  overview,
  base,
  view
}: OverviewContext): ViewChoice[] =>
  shows.map((show) => {
    const current = show === view.show
    const count = overview.viewCounts[show]

    return {
      text: `${showTexts[show]} (${count})`,
      href: current || count === 0 ? null : toViewHref(base, { ...view, show }),
      current
    }
  })

const toTaskItem = (
  base: string,
  { id, name, hint, status }: RequirementRow
): TaskListItem => ({
  title: { text: name },
  href: toRequirementHref(base, id),
  hint: { text: hint },
  status:
    status === 'incomplete'
      ? { tag: { text: statusTexts[status] } }
      : { text: statusTexts[status] }
})

const toGroups = ({ overview, base }: OverviewContext): TaskGroup[] =>
  overview.groups.map(({ heading, rows }) => ({
    heading,
    items: rows.map((row) => toTaskItem(base, row))
  }))

const toGate = (
  context: OverviewContext,
  gate: RequirementsGate
): Gate | null => {
  const { incompleteCount: count, items } = gate

  if (count === 0) {
    return null
  }

  return {
    heading: `${count} ${plural(count, 'requirement needs', 'requirements need')} values before this agreement can be offered`,
    items: items.map(({ id, name, subjectsShort, missingCount }) => ({
      text: name,
      href: toRequirementHref(context.base, id),
      detail: ` for ${subjectsShort} (${missingCount} ${plural(missingCount, 'value', 'values')} missing)`
    })),
    seeAll:
      count > items.length
        ? {
            text: `See all ${count} incomplete requirements`,
            href: toViewHref(context.base, {
              ...context.view,
              show: 'incomplete'
            })
          }
        : null
  }
}

const toChanges = ({ overview, base }: OverviewContext) =>
  overview.changeCount
    ? {
        text: `See all ${overview.changeCount} ${plural(overview.changeCount, 'change', 'changes')} to these requirements`,
        href: `${base}/changes`
      }
    : null

const isLocked = ({ agreement }: RequirementsOverview) =>
  agreement !== null && !agreement.requirementsEditable

const showHeadings: Record<Show, string> = {
  all: 'Agreement requirements',
  incomplete: 'Incomplete requirements',
  tailored: 'Tailored requirements',
  added: 'Added requirements',
  removed: 'Removed requirements'
}

const toOverviewHeading = (
  overview: RequirementsOverview,
  { grouping, show }: RequirementsView
) =>
  `${showHeadings[show]}${grouping === 'subject' ? ` by ${subjectGrouping(overview)}` : ''}`

const toAgreementPage = (
  context: OverviewContext,
  agreement: NonNullable<RequirementsOverview['agreement']>
) => {
  const { overview, base, view } = context
  const locked = isLocked(overview)

  return {
    agreement: {
      number: agreement.agreementNumber,
      status: capitalise(agreement.state)
    },
    viewOnly: overview.access === 'view-only' && !locked,
    locked: locked
      ? `This agreement is ${agreement.state}, so its requirements cannot be changed`
      : null,
    gate: overview.gate ? toGate(context, overview.gate) : null,
    addHref: overview.canAdd ? toAddHref(base) : null,
    groupBy: toGroupByChoices(context),
    show: toShowChoices(context),
    groups: toGroups(context),
    empty: overview.groups.length ? null : emptyTexts[view.show],
    changes: toChanges(context)
  }
}

const noAgreementPage = {
  agreement: null,
  viewOnly: false,
  locked: null,
  gate: null,
  addHref: null,
  groupBy: [],
  show: [],
  groups: [],
  empty: null,
  changes: null
}

export const toRequirementsOverviewPage = (
  code: string,
  clientRef: string,
  overview: RequirementsOverview,
  view: RequirementsView,
  banner: RequirementBanner | null
): RequirementsOverviewPage => {
  const chrome = toRequirementsChrome(code, clientRef, overview)
  const context = { overview, base: chrome.requirementsHref, view }
  const heading = toOverviewHeading(overview, view)

  return {
    ...chrome,
    pageTitle: toRequirementsPageTitle(heading),
    heading,
    banner,
    ...(overview.agreement
      ? toAgreementPage(context, overview.agreement)
      : noAgreementPage)
  }
}
