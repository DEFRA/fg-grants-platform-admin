import '@hapi/yar'

import type {
  StoredSearch,
  StoredSearchKey
} from '../../dev-ops/view-models/stored-search.ts'
import type { TokenNotice } from '../../dev-ops/view-models/access-token-messages.ts'
import type { DefinitionFetchFlash } from '../../dev-ops/view-models/definition-fetch.ts'
import type { EventNotice } from '../../dev-ops/view-models/event-banners.ts'
import type { PurgeFormNotice } from '../../dev-ops/view-models/event-page.view-model.ts'
import type { HeldSaves } from '../../dev-ops/view-models/held-saves.ts'
import type {
  RequirementChangeKey,
  RequirementChangeNotice
} from '../../grant-ops/view-models/requirement-banners.view-model.ts'
import type {
  RequirementsView,
  RequirementsViewKey
} from '../../grant-ops/view-models/requirements-view.view-model.ts'

declare module '@hapi/yar' {
  interface YarFlashes {
    claimableItemCreated: string
    claimableItemUpdated: string
    claimableItemRefused: { text: string }
    /** Which requirements a change touched, for the overview to describe; never their wording. */
    [key: RequirementChangeKey]: RequirementChangeNotice
    allowListSaved: string
    grantSettingsChanged: string
    allowListActiveTab: 'grant-setup' | 'who-can-apply'
    /** Both event writes: `action` says which one this was. */
    redriveOutcome: EventNotice
    purgeForm: PurgeFormNotice
    definitionFetchOutcome: DefinitionFetchFlash
    /** The words an access token write leaves for the page it goes back to; never the token itself. */
    accessTokenNotice: TokenNotice
    /** The run a Run just held, so the page it lands on, and only that one, puts focus on the count. */
    exploreArrival: string
  }

  interface YarValues {
    [key: StoredSearchKey]: StoredSearch
    /** Saves the service didn't answer, the operator's own edits, by event. */
    heldSaves: HeldSaves
    /** The requirements view last looked at, per application. */
    [key: RequirementsViewKey]: RequirementsView
  }
}
