import type {
  RequirementDetail,
  RequirementRef
} from '../repositories/requirements.repository.ts'
import { findRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import type { RequirementPageOutcome } from './get-requirements.use-case.ts'
import { toRolesUnavailable } from './get-requirements.use-case.ts'
import { requireFullRequirementsAccessUseCase } from './require-full-requirements-access.use-case.ts'

export type RequirementChange = 'canEdit' | 'canSplit' | 'canRemove'

const toRequirementPage = (
  page: RequirementDetail,
  change: RequirementChange
): RequirementPageOutcome<RequirementDetail> =>
  requireFullRequirementsAccessUseCase(page) ??
  (page.requirement[change] ? { kind: 'page', page } : { kind: 'unavailable' })

/** A refused change is drawn again only while the requirement still allows it; otherwise the overview says why. */
export const toRefusedChange = (
  outcome: RequirementWriteOutcome<RequirementDetail>,
  change: RequirementChange
): RequirementWriteOutcome<RequirementDetail> => {
  if (outcome.kind !== 'refused') {
    return outcome
  }

  const page = toRequirementPage(outcome.refusal.page, change)

  if (page.kind === 'unavailable') {
    return { kind: 'unavailable', reason: 'gone' }
  }

  return page.kind === 'page' ? outcome : page
}

export const findRequirementPage = async (
  ref: RequirementRef,
  change: RequirementChange
): Promise<RequirementPageOutcome<RequirementDetail>> =>
  findRequirement(ref).then(
    (page) => toRequirementPage(page, change),
    toRolesUnavailable
  )

export const viewRequirementUseCase = async (
  ref: RequirementRef
): Promise<RequirementPageOutcome<RequirementDetail>> =>
  findRequirement(ref).then(
    (page) => ({ kind: 'page' as const, page }),
    toRolesUnavailable
  )
