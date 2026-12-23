import type { GrantWindowView } from '../repositories/grant-settings.repository.ts'
import { toAdminHref, toGrantCaption } from './allow-list-page.view-model.ts'
import type {
  WindowFormError,
  WindowFormValues
} from './window-form.view-model.ts'
import { toFormFeedback } from './window-form.view-model.ts'
import { statusColours, statusLabels } from './window-status.view-model.ts'
import { toLocalInputValue } from './window-time.view-model.ts'

export const toChangeWindowHref = (code: string, windowId: string): string =>
  `${toAdminHref(code)}/windows/${encodeURIComponent(windowId)}/change`

export const toWindowChangedNotice = (name: string): string =>
  `${name} window updated`

/** The form filled in with the window's times as UK time. */
export const toWindowFormValues = ({
  name,
  opensAt,
  closesAt
}: GrantWindowView): WindowFormValues => ({
  name,
  opensAt: toLocalInputValue(opensAt),
  closesAt: toLocalInputValue(closesAt)
})

export interface ChangeWindowPage {
  pageTitle: string
  grantCaption: string
  windowName: string
  status: string
  statusColour: string
  backHref: string
  formAction: string
  revision: unknown
  values: WindowFormValues
  errors: ReturnType<typeof toFormFeedback>['errors']
  errorSummary: ReturnType<typeof toFormFeedback>['errorSummary']
}

export const toChangeWindowPage = (
  code: string,
  window: GrantWindowView,
  {
    revision,
    values,
    errors = [],
    notSaved
  }: {
    revision: unknown
    values: WindowFormValues
    errors?: WindowFormError[]
    /** A refusal the page explains as a whole, not against a field. */
    notSaved?: string
  }
): ChangeWindowPage => {
  const feedback = toFormFeedback(errors, notSaved)

  return {
    pageTitle: `${feedback.errorSummary.length > 0 ? 'Error: ' : ''}Change ${window.name}`,
    grantCaption: toGrantCaption(code),
    windowName: window.name,
    status: statusLabels[window.status],
    statusColour: statusColours[window.status],
    backHref: toAdminHref(code),
    formAction: toChangeWindowHref(code, window.id),
    revision,
    values,
    ...feedback
  }
}
