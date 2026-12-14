import type {
  RequirementDetail,
  RequirementRemoval,
  RequirementRemoved
} from '../repositories/requirements.repository.ts'
import { removeRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import { requirementSaved, toRequirementDetailOutcome } from './gas-refusal.ts'
import { toRefusedChange } from './view-requirement.use-case.ts'

const toRemovedOutcome = ({
  requirementId,
  removedRequirementId
}: RequirementRemoved): RequirementWriteOutcome<RequirementDetail> =>
  removedRequirementId
    ? {
        kind: 'saved',
        requirementId: removedRequirementId,
        remainingRequirementId: requirementId
      }
    : requirementSaved({ requirementId })

export const removeRequirementUseCase = async (
  removal: RequirementRemoval
): Promise<RequirementWriteOutcome<RequirementDetail>> =>
  removeRequirement(removal)
    .then(toRemovedOutcome, toRequirementDetailOutcome)
    .then((outcome) => toRefusedChange(outcome, 'canRemove'))
