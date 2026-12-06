import type {
  AddChoicePage,
  ApplicationRef
} from '../repositories/requirements.repository.ts'
import { findAddChoice } from '../repositories/requirements.repository.ts'
import { toRolesUnavailable } from './get-requirements.use-case.ts'
import { requireFullRequirementsAccessUseCase } from './require-full-requirements-access.use-case.ts'

export type ChooseTemplateOutcome =
  | { kind: 'page'; page: AddChoicePage }
  | { kind: 'none' }
  | { kind: 'only'; templateCode: string }
  | { kind: 'roles-unavailable' }

const toChoice = (page: AddChoicePage): ChooseTemplateOutcome => {
  const locked = requireFullRequirementsAccessUseCase(page)
  const [first] = locked ? [] : page.templates

  if (!first) {
    return { kind: 'none' }
  }

  return page.skipChoice
    ? { kind: 'only', templateCode: first.code }
    : { kind: 'page', page }
}

export const chooseTemplateUseCase = async (
  ref: ApplicationRef
): Promise<ChooseTemplateOutcome> =>
  findAddChoice(ref).then(toChoice, toRolesUnavailable)
