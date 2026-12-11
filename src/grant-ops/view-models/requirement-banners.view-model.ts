import type { NotAddableTemplate } from '../repositories/requirements.repository.ts'
import type {
  BannerRequirement,
  RequirementsOverview
} from '../use-cases/get-requirements.use-case.ts'
import type { RefusalReason } from '../use-cases/submit-requirement.use-case.ts'
import { toRequirementHref } from './requirements-chrome.view-model.ts'
import {
  capitalise,
  formatTimeOnDate,
  plural
} from './requirement-format.view-model.ts'

export type RequirementChangeKey = `requirementChange:${string}`

/** Per application, so a change on one never shows its banner on another open in the same session. */
export const toRequirementChangeKey = (
  code: string,
  clientRef: string
): RequirementChangeKey => `requirementChange:${code}/${clientRef}`

export type RequirementChangeKind =
  | 'saved'
  | 'added'
  | 'split'
  | 'removed'
  | 'restored'
  | 'not-saved'
  | 'not-restored'

/** What a refused change flashes: a refused restore never says who removed the requirement, as that is what it undoes. */
export const toRefusedKind = (
  kind: RequirementChangeKind
): RequirementChangeKind => (kind === 'restored' ? 'not-restored' : 'not-saved')

export interface RequirementChangeNotice {
  kind: RequirementChangeKind
  requirementId: string
  splitRequirementId?: string
  remainingRequirementId?: string
  reason?: RefusalReason
}

export interface NotAddedNotice {
  kind: 'not-added'
  reason: RefusalReason
  template: NotAddableTemplate | null
}

export interface RequirementBanner {
  type: 'success' | 'important'
  heading: string
  body: string
  link: { text: string; href: string } | null
}

interface BannerContext {
  notice: RequirementChangeNotice
  requirement: BannerRequirement
  overview: RequirementsOverview
  requirementsHref: string
  href: string
}

const viewLink = ({ requirement, href }: BannerContext) => ({
  text: `View ${requirement.title}`,
  href
})

const success = (
  context: BannerContext,
  change: string,
  body: string,
  link: RequirementBanner['link'] = viewLink(context)
): RequirementBanner => ({
  type: 'success',
  heading: `${context.requirement.title} ${change}`,
  body,
  link
})

const shortOf = ({ requirement }: BannerContext) => requirement.subjectsShort

const splitBody = ({ notice, requirement, overview }: BannerContext) => {
  const moved = overview.requirements.find(
    ({ id }) => id === notice.splitRequirementId
  )
  const recording = moved?.splitValues ? ` recording ${moved.splitValues}` : ''
  const movedText = moved
    ? `${capitalise(moved.subjectPlaces)} now has its own requirement${recording}. `
    : ''

  return `${movedText}${capitalise(requirement.subjectPlaces)} ${plural(requirement.subjectCount, 'keeps', 'keep')} the original.`
}

const findRequirement = ({ overview }: BannerContext, id: string | undefined) =>
  overview.requirements.find((requirement) => requirement.id === id)

const restoreLink = ({ href }: BannerContext) => ({ text: 'Restore it', href })

const placesOf = ({ requirement }: BannerContext) => requirement.subjectPlaces

const removed = (context: BannerContext): RequirementBanner => {
  const remaining = findRequirement(
    context,
    context.notice.remainingRequirementId
  )

  return remaining
    ? success(
        context,
        `removed from ${placesOf(context)}`,
        `It still applies to ${remaining.subjectPlaces}.`,
        restoreLink(context)
      )
    : success(
        context,
        'removed',
        `It no longer applies to ${shortOf(context)}.`,
        restoreLink(context)
      )
}

const restored = (context: BannerContext): RequirementBanner =>
  context.requirement.latestRestoral?.partial
    ? success(
        context,
        `restored for ${placesOf(context)}`,
        `It is now a separate requirement for ${placesOf(context)}, with the same values as before.`,
        { text: 'View it', href: context.href }
      )
    : success(context, 'restored', `It applies to ${shortOf(context)} again.`)

const goneBody = 'This requirement can no longer be changed.'

const busyBody = 'Someone else was changing this agreement at the same time.'

const staleBody = ({ requirement }: BannerContext) =>
  requirement.lastChange
    ? `${requirement.lastChange.actorName} changed this requirement at ${formatTimeOnDate(requirement.lastChange.at)}.`
    : goneBody

const reasonBodies: Partial<
  Record<RefusalReason, (context: BannerContext) => string>
> = {
  stale: staleBody,
  busy: () => busyBody
}

const notAddedBody = (template: NotAddableTemplate): string => {
  switch (template.reason) {
    case 'already-included':
      return 'It is already in this agreement.'
    case 'not-applicable':
      return 'It does not apply to this agreement.'
    case 'all-subjects-covered':
      return `It already applies to every ${template.subjectNoun.one} it can apply to.`
  }
}

const notAddedBanner = (heading: string, body: string): RequirementBanner => ({
  type: 'important',
  heading,
  body,
  link: null
})

const notAdded = ({ reason, template }: NotAddedNotice): RequirementBanner => {
  if (reason === 'busy') {
    return notAddedBanner('Your requirement was not added', busyBody)
  }

  return template
    ? notAddedBanner(`${template.title} was not added`, notAddedBody(template))
    : notAddedBanner(
        'The requirement was not added',
        'It can no longer be added to this agreement.'
      )
}

const notSavedBody = (
  context: BannerContext
): { body: string; removed: boolean } => {
  const { notice, requirement } = context
  const { removal } = requirement

  if (notice.kind === 'not-saved' && notice.reason !== 'locked' && removal) {
    return {
      body: `${removal.actorName} removed this requirement at ${formatTimeOnDate(removal.at)}, so it cannot be changed.`,
      removed: true
    }
  }

  const reasonBody = reasonBodies[notice.reason ?? 'gone']

  return {
    body: reasonBody ? reasonBody(context) : goneBody,
    removed: false
  }
}

const notSaved = (context: BannerContext): RequirementBanner => {
  const { body, removed } = notSavedBody(context)

  return {
    type: 'important',
    heading: `Your change to ${context.requirement.title} was not saved`,
    body,
    link: removed
      ? { text: 'View the removed requirement', href: context.href }
      : viewLink(context)
  }
}

const notRestoredBanner = (
  context: BannerContext,
  body: string,
  link: RequirementBanner['link']
): RequirementBanner => ({
  type: 'important',
  heading: `${context.requirement.title} was not restored`,
  body,
  link
})

/** A restore refused because it was already restored, or because the requirement has been added again, says so; any other refusal is not saved. */
const notRestored = (context: BannerContext): RequirementBanner => {
  const { notice, requirement, requirementsHref } = context
  const { latestRestoral, addedAgain } = requirement

  if (notice.reason === 'restored' && latestRestoral) {
    return notRestoredBanner(
      context,
      `${latestRestoral.actorName} restored it at ${formatTimeOnDate(latestRestoral.at)}.`,
      viewLink(context)
    )
  }

  if (notice.reason === 'covered' && addedAgain) {
    return notRestoredBanner(
      context,
      `It has been added again for ${addedAgain.subjectPlaces}, so restoring it would duplicate it.`,
      {
        text: 'View the new requirement',
        href: toRequirementHref(requirementsHref, addedAgain.requirementId)
      }
    )
  }

  return notSaved(context)
}

const banners: Record<
  RequirementChangeKind,
  (context: BannerContext) => RequirementBanner
> = {
  saved: (context) =>
    success(context, 'saved', `It now reads: ${context.requirement.text}`),
  added: (context) =>
    success(context, 'added', `It applies to ${shortOf(context)}.`),
  split: (context) => success(context, 'split', splitBody(context), null),
  removed,
  restored,
  'not-saved': notSaved,
  'not-restored': notRestored
}

export const toRequirementBanner = (
  notice: RequirementChangeNotice | NotAddedNotice | undefined,
  overview: RequirementsOverview,
  requirementsHref: string
): RequirementBanner | null => {
  if (notice?.kind === 'not-added') {
    return notAdded(notice)
  }

  const requirement = overview.requirements.find(
    ({ id }) => id === notice?.requirementId
  )

  return notice && requirement
    ? banners[notice.kind]({
        notice,
        requirement,
        overview,
        requirementsHref,
        href: toRequirementHref(requirementsHref, requirement.id)
      })
    : null
}
