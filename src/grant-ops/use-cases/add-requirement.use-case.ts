import type {
  AddTemplatePage,
  RequirementAddition
} from '../repositories/requirements.repository.ts'
import { addRequirement } from '../repositories/requirements.repository.ts'
import type { RequirementWriteOutcome } from './gas-refusal.ts'
import { requirementSaved, toAddTemplatePageOutcome } from './gas-refusal.ts'

export const addRequirementUseCase = async (
  addition: RequirementAddition
): Promise<RequirementWriteOutcome<AddTemplatePage>> =>
  addRequirement(addition).then(requirementSaved, toAddTemplatePageOutcome)
