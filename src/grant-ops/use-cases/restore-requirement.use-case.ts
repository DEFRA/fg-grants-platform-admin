import type {
  RequirementDetail,
  RequirementInclusion
} from '../repositories/requirements.repository.ts'
import { restoreRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import { requirementSaved, toRequirementDetailOutcome } from './gas-refusal.ts'

export const restoreRequirementUseCase = async (
  restoration: RequirementInclusion
): Promise<RequirementWriteOutcome<RequirementDetail>> =>
  restoreRequirement(restoration).then(
    requirementSaved,
    toRequirementDetailOutcome
  )
