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
import type { LegacyAgreementImportResult } from '../../dev-ops/use-cases/import-legacy-agreements.use-case.ts'

declare module '@hapi/yar' {
  interface YarFlashes {
    claimableItemCreated: string
    claimableItemUpdated: string
    claimableItemRefused: { text: string }
    allowListSaved: string
    allowListActiveTab: 'who-can-apply'
    /** Both event writes: `action` says which one this was. */
    redriveOutcome: EventNotice
    purgeForm: PurgeFormNotice
    definitionFetchOutcome: DefinitionFetchFlash
    /** The words an access token write leaves for the page it goes back to; never the token itself. */
    accessTokenNotice: TokenNotice
    /** The run a Run just held, so the page it lands on, and only that one, puts focus on the count. */
    exploreArrival: string
    /** Temporary FGP-1320: the legacy Agreement import's report, shown once. */
    legacyAgreementsResult: LegacyAgreementImportResult
  }

  interface YarValues {
    [key: StoredSearchKey]: StoredSearch
    /** Saves the service didn't answer, the operator's own edits, by event. */
    heldSaves: HeldSaves
  }
}
