import { toAdminHref } from './allow-list-page.view-model.ts'

export const saveFailedStatusCode = 500

const pageTitle = 'Sorry, there is a problem with the service'

/** Nothing was being saved, so there is nothing to say was not saved. */
export const toReadFailedPage = () => ({ pageTitle })

export const toSaveFailedPage = (code: string, grantName: string) => ({
  pageTitle,
  saveFailed: {
    backHref: toAdminHref(code),
    backText: `Go back to ${grantName}`
  }
})
