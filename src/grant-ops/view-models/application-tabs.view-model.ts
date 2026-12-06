export type ApplicationTabId = 'claims' | 'requirements'

export interface Tab {
  text: string
  href: string
  current: boolean
}

const tabLabels: Record<ApplicationTabId, string> = {
  claims: 'Claims',
  requirements: 'Agreement requirements'
}

const tabOrder = Object.keys(tabLabels) as ApplicationTabId[]

export const toApplicationHref = (code: string, clientRef: string): string =>
  `/grant-ops/grants/${encodeURIComponent(code)}/applications/${encodeURIComponent(clientRef)}`

export const toApplicationTabHref = (
  code: string,
  clientRef: string,
  tab: ApplicationTabId
): string => `${toApplicationHref(code, clientRef)}/${tab}`

// The application data and payments pages arrive with later tickets, so
// those tabs have nowhere to go yet.
export const toApplicationTabs = (
  code: string,
  clientRef: string,
  availableTabs: string[],
  current: ApplicationTabId
): Tab[] => [
  { text: 'Application data', href: '#', current: false },
  ...tabOrder
    .filter((tab) => availableTabs.includes(tab))
    .map((tab) => ({
      text: tabLabels[tab],
      href: toApplicationTabHref(code, clientRef, tab),
      current: tab === current
    })),
  { text: 'Payments', href: '#', current: false }
]
