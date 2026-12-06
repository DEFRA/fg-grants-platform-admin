import type {
  RequirementDetail,
  RequirementEdit,
  RequirementEdited
} from '../repositories/requirements.repository.ts'
import { editRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import { requirementSaved, toRequirementDetailOutcome } from './gas-refusal.ts'
import { toRefusedChange } from './view-requirement.use-case.ts'

export type {
  FieldRefusal,
  RefusalReason,
  RequirementRefusal,
  RequirementWriteOutcome
} from './gas-refusal.ts'

const toSaveOutcome = (
  edited: RequirementEdited
): RequirementWriteOutcome<RequirementDetail> =>
  edited.changed ? requirementSaved(edited) : { kind: 'unchanged' }

export const submitRequirementUseCase = async (
  edit: RequirementEdit
): Promise<RequirementWriteOutcome<RequirementDetail>> =>
  editRequirement(edit)
    .then(toSaveOutcome, toRequirementDetailOutcome)
    .then((outcome) => toRefusedChange(outcome, 'canEdit'))
