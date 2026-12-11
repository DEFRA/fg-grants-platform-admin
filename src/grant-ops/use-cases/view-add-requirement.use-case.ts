import type {
  AddTemplatePage,
  ApplicationRef,
  NotAddableTemplate
} from '../repositories/requirements.repository.ts'
import { findAddTemplate } from '../repositories/requirements.repository.ts'
import { toNotAddable } from './gas-refusal.ts'
import type { RequirementPageOutcome } from './get-requirements.use-case.ts'
import { toRolesUnavailable } from './get-requirements.use-case.ts'
import { requireFullRequirementsAccessUseCase } from './require-full-requirements-access.use-case.ts'

export interface AddRequirementRef extends ApplicationRef {
  templateCode: string
}

export type AddTemplatePageOutcome =
  | RequirementPageOutcome<AddTemplatePage>
  | { kind: 'not-addable'; template: NotAddableTemplate | null }

const toAddTemplateRefusal = (error: unknown): AddTemplatePageOutcome => {
  const notAddable = toNotAddable(error)

  return notAddable
    ? { kind: 'not-addable', ...notAddable }
    : toRolesUnavailable(error)
}

export const viewAddRequirementUseCase = async (
  ref: AddRequirementRef
): Promise<AddTemplatePageOutcome> =>
  findAddTemplate(ref).then(
    (page) =>
      requireFullRequirementsAccessUseCase(page) ?? { kind: 'page', page },
    toAddTemplateRefusal
  )
