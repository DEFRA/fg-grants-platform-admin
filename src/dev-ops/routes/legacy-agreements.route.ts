import type { Request, ResponseToolkit, ServerRoute } from '@hapi/hapi'

import { toActor } from '../../common/view-models/actor.ts'
import { importLegacyAgreementsUseCase } from '../use-cases/import-legacy-agreements.use-case.ts'
import {
  legacyAgreementsCode,
  legacyAgreementsImportPath,
  legacyAgreementsPath,
  legacyAgreementsResultKey,
  toLegacyAgreementsPage
} from '../view-models/legacy-agreements-page.ts'
import { seeOther } from '../view-models/see-other.ts'

// Temporary FGP-1320 page. Remove after cutover.

/** The page, with the last import's report when one has just run. */
export const viewLegacyAgreementsRoute: ServerRoute = {
  method: 'GET',
  path: legacyAgreementsPath,
  handler(request: Request, h: ResponseToolkit) {
    const [result] = request.yar.flash(legacyAgreementsResultKey)

    return h
      .view('legacy-agreements', toLegacyAgreementsPage(result))
      .header('cache-control', 'no-store')
  }
}

/** Runs the import, then shows its report on the page once. */
export const importLegacyAgreementsRoute: ServerRoute = {
  method: 'POST',
  path: legacyAgreementsImportPath,
  async handler(request: Request, h: ResponseToolkit) {
    const result = await importLegacyAgreementsUseCase(
      legacyAgreementsCode,
      toActor(request)
    )
    // Clear first: flash appends, and only the latest report should show.
    request.yar.flash(legacyAgreementsResultKey)
    request.yar.flash(legacyAgreementsResultKey, result)

    return h.redirect(legacyAgreementsPath).code(seeOther)
  }
}
