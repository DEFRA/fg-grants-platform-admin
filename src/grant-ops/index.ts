import type { Server } from '@hapi/hapi'

import { asOperator } from '../common/as-operator.ts'
import { roles } from '../common/roles.ts'
import { scopedTo } from '../server/plugins/auth/scoped-to.ts'
import { viewOptions } from '../server/plugins/views/index.ts'
import {
  changeClaimableItemRoute,
  updateClaimableItemRoute
} from './routes/change-claimable-item.route.ts'
import {
  createClaimableItemRoute,
  newClaimableItemRoute
} from './routes/new-claimable-item.route.ts'
import {
  replaceAllowListRoute,
  resetAllowListRoute,
  viewAllowListRoute
} from './routes/allow-list.route.ts'
import {
  addWindowRoute,
  viewAddWindowRoute
} from './routes/add-window.route.ts'
import {
  changeWindowRoute,
  viewChangeWindowRoute
} from './routes/change-window.route.ts'
import {
  removeWindowRoute,
  viewRemoveWindowRoute
} from './routes/remove-window.route.ts'
import { saveGrantSettingsRoute } from './routes/grant-settings.route.ts'
import {
  addRequirementRoute,
  viewAddRequirementRoute
} from './routes/add-requirement.route.ts'
import {
  chooseTemplateRoute,
  viewChooseTemplateRoute
} from './routes/choose-template.route.ts'
import {
  removeRequirementRoute,
  viewRemoveRequirementRoute
} from './routes/remove-requirement.route.ts'
import {
  viewRequirementChangesPageRoute,
  viewRequirementChangesRoute
} from './routes/requirement-changes.route.ts'
import {
  submitRequirementRoute,
  viewRequirementRoute
} from './routes/requirement.route.ts'
import {
  restoreRequirementRoute,
  viewRestoreRequirementRoute
} from './routes/restore-requirement.route.ts'
import {
  splitRequirementRoute,
  viewSplitRequirementRoute
} from './routes/split-requirement.route.ts'
import { viewClaimsRoute } from './routes/view-claims.route.ts'
import { viewGrantOpsRoute } from './routes/view-grant-ops.route.ts'
import { viewGrantTypesRoute } from './routes/view-grant-types.route.ts'
import { viewRequirementsRoutes } from './routes/view-requirements.route.ts'

export const grantOps = {
  plugin: {
    name: 'grant-ops',
    register(server: Server) {
      server.views({
        ...viewOptions,
        relativeTo: import.meta.dirname,
        path: 'views'
      })

      server.route(
        scopedTo(
          roles.grantApplicationsAdmin,
          asOperator([
            viewGrantOpsRoute,
            viewGrantTypesRoute,
            viewAllowListRoute,
            resetAllowListRoute,
            replaceAllowListRoute,
            saveGrantSettingsRoute,
            viewAddWindowRoute,
            addWindowRoute,
            viewChangeWindowRoute,
            changeWindowRoute,
            viewRemoveWindowRoute,
            removeWindowRoute,
            viewClaimsRoute,
            newClaimableItemRoute,
            createClaimableItemRoute,
            changeClaimableItemRoute,
            updateClaimableItemRoute,
            ...viewRequirementsRoutes,
            viewRequirementChangesRoute,
            viewRequirementChangesPageRoute,
            viewRequirementRoute,
            submitRequirementRoute,
            viewChooseTemplateRoute,
            chooseTemplateRoute,
            viewAddRequirementRoute,
            addRequirementRoute,
            viewSplitRequirementRoute,
            splitRequirementRoute,
            viewRemoveRequirementRoute,
            removeRequirementRoute,
            viewRestoreRequirementRoute,
            restoreRequirementRoute
          ])
        )
      )
    }
  }
}
