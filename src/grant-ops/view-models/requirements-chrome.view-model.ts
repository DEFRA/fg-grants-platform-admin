import type { RequirementsShell } from '../use-cases/get-requirements.use-case.ts'
import { toHeader } from './application-header.view-model.ts'
import type { Header } from './application-header.view-model.ts'
import {
  toApplicationTabHref,
  toApplicationTabs
} from './application-tabs.view-model.ts'
import type { Tab } from './application-tabs.view-model.ts'

export interface RequirementsChrome {
  header: Header
  tabs: Tab[]
  requirementsHref: string
}

export const toRequirementsHref = (code: string, clientRef: string): string =>
  toApplicationTabHref(code, clientRef, 'requirements')

export const toAddHref = (requirementsHref: string): string =>
  `${requirementsHref}/add`

export const toAddTemplateHref = (
  requirementsHref: string,
  templateCode: string
): string =>
  `${toAddHref(requirementsHref)}/${encodeURIComponent(templateCode)}`

export const toRequirementHref = (
  requirementsHref: string,
  requirementId: string
): string => `${requirementsHref}/${encodeURIComponent(requirementId)}`

export const toRequirementsChrome = (
  code: string,
  clientRef: string,
  { banner, availableTabs }: Pick<RequirementsShell, 'banner' | 'availableTabs'>
): RequirementsChrome => ({
  header: toHeader(banner),
  tabs: toApplicationTabs(code, clientRef, availableTabs, 'requirements'),
  requirementsHref: toRequirementsHref(code, clientRef)
})

const sectionName = 'Agreement requirements'

export const toRequirementsPageTitle = (
  heading: string,
  hasErrors = false
): string =>
  `${hasErrors ? 'Error: ' : ''}${heading}${heading.startsWith(sectionName) ? '' : ` - ${sectionName}`}`
