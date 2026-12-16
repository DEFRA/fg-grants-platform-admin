import { toAdminHref } from './allow-list-page.view-model.ts'

export const saveFailedStatusCode = 500

export const toSaveFailedPage = (code: string, grantName: string) => ({
  pageTitle: 'Sorry, there is a problem with the service',
  backHref: toAdminHref(code),
  backText: `Go back to ${grantName}`
})
