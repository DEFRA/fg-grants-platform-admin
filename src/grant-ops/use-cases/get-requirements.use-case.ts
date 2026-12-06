import type {
  ApplicationRef,
  Grouping,
  RequirementChangesPage,
  RequirementsOverview,
  Show
} from '../repositories/requirements.repository.ts'
import {
  findRequirementChanges,
  findRequirementsView
} from '../repositories/requirements.repository.ts'
import {
  isCaseworkingRolesUnavailable,
  refuseRequirementsAccessDenied,
  toGasRefusal
} from './gas-refusal.ts'

export type {
  AddChoicePage,
  AddTemplatePage,
  ApplicationRef,
  BannerRequirement,
  ComponentNode,
  DayMonthValue,
  Grouping,
  ParameterOption,
  ParameterType,
  ParameterValue,
  ParameterValues,
  RequirementChange,
  RequirementChangeAction,
  RequirementChangesPage,
  RequirementDetail,
  RequirementHistoryEntry,
  RequirementView,
  RequirementParameter,
  RequirementRef,
  RequirementRow,
  RequirementsGate,
  RequirementsOverview,
  RequirementsShell,
  RequirementStatus,
  RequirementTemplateDefinition,
  Show,
  SubjectChoice,
  WordingSide
} from '../repositories/requirements.repository.ts'

export type RequirementPageOutcome<T> =
  | { kind: 'page'; page: T }
  | { kind: 'locked' }
  | { kind: 'unavailable' }
  | { kind: 'roles-unavailable' }

export const toRolesUnavailable = (
  error: unknown
): { kind: 'roles-unavailable' } => {
  if (isCaseworkingRolesUnavailable(error)) {
    return { kind: 'roles-unavailable' }
  }

  refuseRequirementsAccessDenied(error)

  throw error
}

export const getRequirementsUseCase = async (
  ref: ApplicationRef,
  view: { grouping: Grouping; show: Show }
): Promise<
  { kind: 'page'; page: RequirementsOverview } | { kind: 'roles-unavailable' }
> =>
  findRequirementsView(ref, view).then(
    (page) => ({ kind: 'page' as const, page }),
    toRolesUnavailable
  )

const changesPageNotFound = 'REQUIREMENT_CHANGES_PAGE_NOT_FOUND'

export type RequirementChangesOutcome =
  | { kind: 'page'; page: RequirementChangesPage }
  | { kind: 'not-found' }
  | { kind: 'roles-unavailable' }

const toChangesRefusal = (error: unknown): RequirementChangesOutcome =>
  toGasRefusal(error)?.errorCode === changesPageNotFound
    ? { kind: 'not-found' }
    : toRolesUnavailable(error)

export const getRequirementChangesUseCase = async (
  ref: ApplicationRef,
  page: number
): Promise<RequirementChangesOutcome> =>
  findRequirementChanges(ref, page).then(
    (changes) => ({ kind: 'page' as const, page: changes }),
    toChangesRefusal
  )
