import type {
  RequirementDetail,
  RequirementSplit
} from '../repositories/requirements.repository.ts'
import { splitRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import { toRequirementDetailOutcome } from './gas-refusal.ts'
import { toRefusedChange } from './view-requirement.use-case.ts'

export const splitRequirementUseCase = async (
  split: RequirementSplit
): Promise<RequirementWriteOutcome<RequirementDetail>> =>
  splitRequirement(split)
    .then(
      ({ requirementId, splitRequirementId }) => ({
        kind: 'saved' as const,
        requirementId,
        splitRequirementId
      }),
      toRequirementDetailOutcome
    )
    .then((outcome) => toRefusedChange(outcome, 'canSplit'))
