import { toAdminHref } from './allow-list-page.view-model.ts'

export const saveFailedStatusCode = 500

/** Nothing was being saved, so there is nothing to say was not saved. */
export const toReadFailedPage = () => ({
  pageTitle: 'Sorry, there is a problem with the service',
  changesNotSaved: false
})

export const toSaveFailedPage = (code: string, grantName: string) => ({
  pageTitle: 'Sorry, there is a problem with the service',
  changesNotSaved: true,
  backHref: toAdminHref(code),
  backText: `Go back to ${grantName}`
})
