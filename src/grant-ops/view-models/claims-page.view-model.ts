import type {
  Banner,
  ClaimableEntitlement,
  Claims,
  ClaimsAccess,
  EntitlementTemplate,
  EntitlementTemplateField,
  SubmittedClaim
} from '../use-cases/get-claims.use-case.ts'
import { toHeader } from './application-header.view-model.ts'
import type { Header } from './application-header.view-model.ts'
import {
  toApplicationHref,
  toApplicationTabHref,
  toApplicationTabs
} from './application-tabs.view-model.ts'
import type { Tab } from './application-tabs.view-model.ts'

// Unit codes a grant definition may carry on a decimal field. Anything not
// named here is shown as the definition spells it, which is more use to a case
// officer than an empty column.
const unitLabels: Record<string, string> = {
  HA: 'Hectares'
}

export interface EntitlementRow {
  claimCode: string
  name: string
  type?: string
  createdCount: number
  maxEntitlements: number
  canCreate: boolean
  createHref?: string
  unavailableReason?: string
}

export interface AwaitingClaimRow {
  entitlementId: string
  claimCode: string
  description: string
  amount: string
  changeHref?: string
}

export interface ClaimedRow {
  name: string
  clientClaimRef: string
  quantity: string
  value: string
  requiresApproval: string
  approvalStatus: string
  paymentStatus: string
}

export interface ClaimsPage {
  claimsHref: string
  header: Header
  tabs: Tab[]
  entitlements: EntitlementRow[]
  awaitingClaims: AwaitingClaimRow[]
  claimed: ClaimedRow[]
}

// The unit a case officer is asked to enter says what kind of entitlement this
// is, so a collected field is preferred over one the definition fixes.
const primaryField = (
  fields: Record<string, EntitlementTemplateField> = {}
): EntitlementTemplateField | undefined => {
  const withUnit = Object.values(fields).filter((field) => field.unit)

  return withUnit.find((field) => field.input) ?? withUnit[0]
}

export const toTypeLabel = (
  template: EntitlementTemplate
): string | undefined => {
  const unit = primaryField(template.fields)?.unit

  return unit ? (unitLabels[unit] ?? unit) : undefined
}

const createHrefFor = (base: string, claimCode: string): string =>
  `${base}/claims/new-entitlement/${encodeURIComponent(claimCode)}#new-entitlement`

const entitlementCount = (template: EntitlementTemplate): number =>
  template.createdCount ?? 0

const unavailableReasonFor = (capacityAvailable: boolean) =>
  capacityAvailable ? undefined : 'Maximum created'

const toEntitlementRow = (
  base: string,
  template: EntitlementTemplate,
  access: ClaimsAccess
): EntitlementRow => {
  const createdCount = entitlementCount(template)
  const capacityAvailable = createdCount < template.maxEntitlements
  const canCreate = access === 'full' && capacityAvailable

  return {
    claimCode: template.claimCode,
    name: template.name,
    type: toTypeLabel(template),
    createdCount,
    maxEntitlements: template.maxEntitlements,
    canCreate,
    createHref: canCreate ? createHrefFor(base, template.claimCode) : undefined,
    unavailableReason: unavailableReasonFor(capacityAvailable)
  }
}

const formatAmount = (value: string | number | boolean): string =>
  typeof value === 'number'
    ? new Intl.NumberFormat('en-GB').format(value)
    : String(value)

const templateFor = (
  claimCode: string,
  templates: EntitlementTemplate[]
): EntitlementTemplate | undefined =>
  templates.find((template) => template.claimCode === claimCode)

const unitFor = (
  template: EntitlementTemplate | undefined,
  fieldName: string
): string | undefined => template?.fields?.[fieldName]?.unit

const amountFieldFor = (
  data: ClaimableEntitlement['data'],
  template: EntitlementTemplate | undefined
) => Object.entries(data).find(([fieldName]) => unitFor(template, fieldName))

const formattedAmount = (
  amountField: [string, ClaimableEntitlement['data'][string]] | undefined,
  template: EntitlementTemplate | undefined
): string => {
  if (!amountField) {
    return ''
  }

  const [fieldName, fieldValue] = amountField
  const unit = unitFor(template, fieldName)

  return unit ? `${formatAmount(fieldValue.value)} ${unit.toLowerCase()}` : ''
}

const toAwaitingClaimRow = (
  base: string,
  claimableEntitlement: ClaimableEntitlement,
  templates: EntitlementTemplate[],
  access: ClaimsAccess
): AwaitingClaimRow => {
  const template = templateFor(claimableEntitlement.claimCode, templates)
  const canChange = access === 'full' && claimableEntitlement.canEdit

  return {
    entitlementId: claimableEntitlement.entitlementId,
    claimCode: claimableEntitlement.claimCode,
    description: claimableEntitlement.description,
    amount: formattedAmount(
      amountFieldFor(claimableEntitlement.data, template),
      template
    ),
    changeHref: canChange
      ? `${base}/claims/entitlements/${encodeURIComponent(claimableEntitlement.entitlementId)}/change#change-entitlement`
      : undefined
  }
}

const pencePerPound = 100

const formatValue = (totalClaimAmountPence: number | null): string => {
  if (totalClaimAmountPence === null) {
    return ''
  }

  const fractionDigits = totalClaimAmountPence % pencePerPound === 0 ? 0 : 2

  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: 'GBP',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(totalClaimAmountPence / pencePerPound)
}

const formatQuantity = (quantity: SubmittedClaim['quantity']): string => {
  if (!quantity) {
    return ''
  }

  const amount = formatAmount(quantity.value)

  return quantity.unit ? `${amount} ${quantity.unit.toLowerCase()}` : amount
}

const toClaimedRow = (claim: SubmittedClaim): ClaimedRow => ({
  name: claim.name,
  clientClaimRef: claim.clientClaimRef,
  quantity: formatQuantity(claim.quantity),
  value: formatValue(claim.totalClaimAmountPence),
  requiresApproval: claim.requiresApproval ? 'Yes' : 'No',
  approvalStatus: '',
  paymentStatus: claim.paymentScheduled ? 'Payment scheduled' : ''
})

export const toClaimsHref = (code: string, clientRef: string): string =>
  toApplicationTabHref(code, clientRef, 'claims')

export const toClaimsPage = (
  code: string,
  clientRef: string,
  {
    banner,
    availableEntitlements,
    claimableEntitlements,
    claims = [],
    access,
    availableTabs
  }: Omit<Claims, 'claims'> & {
    banner: Banner
    claims?: SubmittedClaim[]
  }
): ClaimsPage => {
  const base = toApplicationHref(code, clientRef)

  return {
    claimsHref: toClaimsHref(code, clientRef),
    header: toHeader(banner),
    tabs: toApplicationTabs(code, clientRef, availableTabs, 'claims'),
    entitlements: availableEntitlements.map((template) =>
      toEntitlementRow(base, template, access)
    ),
    awaitingClaims: claimableEntitlements.map((claimableEntitlement) =>
      toAwaitingClaimRow(
        base,
        claimableEntitlement,
        availableEntitlements,
        access
      )
    ),
    claimed: claims.map(toClaimedRow)
  }
}

export const toClaimsRefusalPage = (
  code: string,
  clientRef: string,
  claims: Parameters<typeof toClaimsPage>[2],
  errorSummary: { text: string }[]
) => ({
  pageTitle: 'Error: Claims',
  errorSummary,
  ...toClaimsPage(code, clientRef, claims)
})

export const toClaimsPageTitle = (errorSummary: { text: string }[] = []) =>
  errorSummary.length
    ? { pageTitle: 'Error: Claims', errorSummary }
    : { pageTitle: 'Claims' }
