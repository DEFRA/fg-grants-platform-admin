import type {
  RequirementDetail,
  RequirementRef
} from '../repositories/requirements.repository.ts'
import type { RequirementPageOutcome } from './get-requirements.use-case.ts'
import { findRequirementPage } from './view-requirement.use-case.ts'

export const viewSplitRequirementUseCase = async (
  ref: RequirementRef
): Promise<RequirementPageOutcome<RequirementDetail>> =>
  findRequirementPage(ref, 'canSplit')
