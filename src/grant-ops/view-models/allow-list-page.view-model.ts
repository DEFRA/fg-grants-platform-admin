import type { AllowListView } from '../use-cases/get-allow-list.use-case.ts'

export const allowListSavedKey = 'allowListSaved'
export const allowListActiveTabKey = 'allowListActiveTab'
export const settingsChangedKey = 'grantSettingsChanged'

export const settingsChangedNotice =
  "Someone else changed this grant's settings. Your changes have not been saved."
export const saveProblemMessage =
  'There was a problem saving your changes. Reload the page and try again'
export const allowListNotSavedMessage =
  'The allow list could not be saved. Check the entries and try again.'
export const grantSetupNotSavedMessage =
  'Grant setup could not be saved. Try again.'

type AllowListTab = 'grant-setup' | 'who-can-apply'

interface ErrorSummaryItem {
  text: string
  href?: string
  attributes?: { 'data-error-line': number }
}

export interface AllowListPage {
  activeTab: AllowListTab
  code: string
  pageTitle: string
  formAction: string
  form: AllowListView
  errorSummary: ErrorSummaryItem[]
  resetHref: string
  saved: string | undefined
  notice: string | undefined
}

export const toAdminHref = (code: string): string =>
  `/grant-ops/grants/${encodeURIComponent(code)}/admin`

const toResetHref = (code: string): string => `${toAdminHref(code)}/reset`

interface PageOptions {
  activeTab: AllowListTab
  code: string
  view: AllowListView
  errorSummary: ErrorSummaryItem[]
  saved: string | undefined
  notice?: string | undefined
}

const toPage = ({
  activeTab,
  code,
  view,
  errorSummary,
  saved,
  notice
}: PageOptions): AllowListPage => ({
  activeTab,
  code,
  pageTitle: `${errorSummary.length ? 'Error: ' : ''}${activeTab === 'grant-setup' ? 'Grant setup' : 'Who can apply'}`,
  formAction: toAdminHref(code),
  form: view,
  errorSummary,
  resetHref: toResetHref(code),
  saved,
  notice
})

const toActiveTab = (activeTab: string | undefined): AllowListTab =>
  activeTab === 'who-can-apply' ? activeTab : 'grant-setup'

export const toAllowListPage = (
  code: string,
  view: AllowListView,
  {
    saved,
    activeTab,
    notice
  }: {
    saved: string | undefined
    activeTab: string | undefined
    notice?: string | undefined
  }
): AllowListPage =>
  toPage({
    activeTab: toActiveTab(activeTab),
    code,
    view,
    errorSummary: [],
    saved,
    notice
  })

export const toAllowListInvalidPage = (
  code: string,
  view: AllowListView
): AllowListPage =>
  toPage({
    activeTab: 'who-can-apply',
    code,
    view,
    errorSummary: view.errorSummary,
    saved: undefined
  })

export const toAllowListRefusalPage = (
  code: string,
  view: AllowListView,
  message: string
): AllowListPage =>
  toPage({
    activeTab: 'who-can-apply',
    code,
    view,
    errorSummary: [{ text: message }],
    saved: undefined
  })

/** The caption above a window page's heading, as the screens show it. */
export const toGrantCaption = (code: string): string => `Grant code ${code}`
