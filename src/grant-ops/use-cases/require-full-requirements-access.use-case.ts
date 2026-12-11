import type { RequirementsShell } from '../repositories/requirements.repository.ts'
import { requirementsRoleRefusal } from './gas-refusal.ts'

/** GPA offers a change form only while GAS allows both the access and the change; a locked agreement goes back to the overview, which says why. */
export const requireFullRequirementsAccessUseCase = ({
  access,
  editable
}: Pick<RequirementsShell, 'access' | 'editable'>):
  { kind: 'locked' } | undefined => {
  if (access !== 'full') {
    throw requirementsRoleRefusal()
  }

  return editable ? undefined : { kind: 'locked' }
}
