import {
  createAll,
  Button,
  CharacterCount,
  Checkboxes,
  ErrorSummary,
  Radios,
  SkipLink,
  Tabs
} from 'govuk-frontend'
import { initAllowListCounts } from '../../grant-ops/client/allow-list-count.ts'
import { initAllowListErrorFocus } from '../../grant-ops/client/allow-list-error-focus.ts'
import { initAllowListErrorToggle } from '../../grant-ops/client/allow-list-error-toggle.ts'
import { selectDefaultAllowListTab } from '../../grant-ops/client/allow-list-tabs.ts'
import { initRequirementPreviews } from '../../grant-ops/client/requirement-preview.ts'

createAll(Button)
createAll(CharacterCount)
createAll(Checkboxes)
createAll(Radios)
createAll(SkipLink)
selectDefaultAllowListTab()
createAll(Tabs)
selectDefaultAllowListTab()
initAllowListErrorToggle()
createAll(ErrorSummary)
initAllowListCounts()
initAllowListErrorFocus()
initRequirementPreviews()
