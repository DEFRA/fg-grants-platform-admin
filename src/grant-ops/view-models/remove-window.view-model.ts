import type { GrantWindowView } from '../repositories/grant-settings.repository.ts'
import { toAdminHref, toGrantCaption } from './allow-list-page.view-model.ts'
import { statusColours, statusLabels } from './window-status.view-model.ts'
import { formatUkDateTime } from './window-time.view-model.ts'

export const toRemoveWindowHref = (code: string, windowId: string): string =>
  `${toAdminHref(code)}/windows/${encodeURIComponent(windowId)}/remove`

export const windowNotRemovedMessage =
  'The window could not be removed. Reload the page and try again.'

export const toWindowRemovedNotice = (name: string): string =>
  name ? `${name} window removed` : 'Window removed'

export interface RemoveWindowPage {
  pageTitle: string
  grantCaption: string
  windowName: string
  opens: string
  closes: string
  status: string
  statusColour: string
  revision: unknown
  backHref: string
  formAction: string
  errorSummary: { text: string }[]
}

export const toRemoveWindowPage = (
  code: string,
  window: GrantWindowView,
  { revision, notSaved }: { revision: unknown; notSaved?: string }
): RemoveWindowPage => ({
  pageTitle: `${notSaved ? 'Error: ' : ''}Are you sure you want to remove ${window.name}?`,
  grantCaption: toGrantCaption(code),
  windowName: window.name,
  opens: formatUkDateTime(window.opensAt),
  closes: formatUkDateTime(window.closesAt),
  status: statusLabels[window.status],
  statusColour: statusColours[window.status],
  revision,
  backHref: toAdminHref(code),
  formAction: toRemoveWindowHref(code, window.id),
  errorSummary: notSaved ? [{ text: notSaved }] : []
})
