import type {
  Banner,
  ClaimableEntitlement,
  ClaimsAccess,
  EntitlementTemplate,
  SubmittedClaim
} from '../use-cases/get-claims.use-case.ts'
import {
  toClaimsHref,
  toClaimsPage,
  toTypeLabel
} from './claims-page.view-model.ts'

const banner: Banner = {
  title: { text: 'Example Woodland Holdings', type: 'string' },
  summary: {
    scheme: {
      label: 'Scheme',
      text: 'Woodland Management Plan',
      type: 'string'
    },
    applicationId: {
      label: 'Application ID',
      text: 'WMP-1T9-RXN',
      type: 'string'
    },
    sbi: { label: 'SBI', text: '900000008', type: 'string' }
  }
}

const template = (overrides: Partial<EntitlementTemplate> = {}) =>
  ({
    claimCode: 'ENT_CS_CAPITAL_PA3',
    name: 'PA3 Woodland Management Plan entitlement',
    description: 'The maximum eligible woodland area that can be claimed.',
    materialised: false,
    fields: {
      totalHectares: {
        input: true,
        label: 'Total area of eligible woodland',
        unitType: 'decimal',
        decimalPlaces: 4,
        unit: 'HA'
      }
    },
    maxEntitlements: 1,
    availableAt: [{ phase: 'PRE_AWARD' }],
    ...overrides
  }) as EntitlementTemplate

const awaitingClaim = (
  overrides: Partial<ClaimableEntitlement> = {}
): ClaimableEntitlement => ({
  source: 'persisted',
  claimCode: 'ENT_CS_CAPITAL_PA3',
  name: 'Woodland Management Plan (PA3)',
  description: 'Entitlement for Woodland Management Plan (PA3).',
  data: { totalHectares: { value: 455000 } },
  entitlementId: 'entitlement-1',
  instanceNumber: 1,
  claim: {},
  canEdit: true,
  ...overrides
})

const submittedClaim = (
  overrides: Partial<SubmittedClaim> = {}
): SubmittedClaim => ({
  clientClaimRef: 'WMP-EXAMPLE-002-C07',
  claimCode: 'ENT_CS_CAPITAL_PA3',
  name: 'PA3 Woodland Management Plan entitlement',
  quantity: { value: 23, unit: 'HA' },
  totalClaimAmountPence: 150000,
  requiresApproval: false,
  paymentScheduled: true,
  submittedAt: '2026-09-15T12:50:08.932Z',
  ...overrides
})

const page = (
  availableEntitlements: EntitlementTemplate[] = [],
  claimsBanner: Banner = banner,
  claimableEntitlements: ClaimableEntitlement[] = []
) =>
  toClaimsPage('woodland', 'WMP-1T9-RXN', {
    banner: claimsBanner,
    availableEntitlements,
    claimableEntitlements,
    claims: [],
    availableTabs: ['claims'],
    access: 'full'
  })

const accessPage = (access: ClaimsAccess) =>
  toClaimsPage('woodland', 'WMP-1T9-RXN', {
    banner,
    availableEntitlements: [template()],
    claimableEntitlements: [awaitingClaim()],
    claims: [],
    availableTabs: ['claims'],
    access
  })

const claimed = (claims: SubmittedClaim[]) =>
  toClaimsPage('woodland', 'WMP-1T9-RXN', {
    banner,
    availableEntitlements: [],
    claimableEntitlements: [],
    claims,
    availableTabs: ['claims'],
    access: 'full'
  }).claimed

describe('toClaimsPage', () => {
  test('titles the header with what the grant configured', () => {
    expect(page().header.title).toBe('Example Woodland Holdings')
  })

  // Which fields appear, their labels and their order belong to the grant
  // definition, so this maps them without naming one.
  test('carries the configured summary fields in order', () => {
    expect(page().header.summary).toEqual([
      { label: 'Scheme', text: 'Woodland Management Plan' },
      { label: 'Application ID', text: 'WMP-1T9-RXN' },
      { label: 'SBI', text: '900000008' }
    ])
  })

  test('shows any field a grant adds to its banner', () => {
    const { header } = page([], {
      summary: {
        agreement: { label: 'Agreement', text: 'FPTT900000001', type: 'string' }
      }
    })

    expect(header.summary).toEqual([
      { label: 'Agreement', text: 'FPTT900000001' }
    ])
  })

  test('reads a value that is not text', () => {
    const { header } = page([], {
      summary: { hectares: { label: 'Hectares', text: 40.25, type: 'number' } }
    })

    expect(header.summary).toEqual([{ label: 'Hectares', text: '40.25' }])
  })

  // A grant configuring no title is a config gap rather than a page to refuse,
  // so the summary still renders. A grant configuring no banner at all has no
  // claims page, which the route answers as a 404.
  test('renders the summary when a banner carries no title', () => {
    const { header } = page([], {
      summary: { sbi: { label: 'SBI', text: '900000008', type: 'string' } }
    })

    expect(header.title).toBe('')
    expect(header.summary).toEqual([{ label: 'SBI', text: '900000008' }])
  })

  test('renders the title when a banner carries no summary', () => {
    const { header } = page([], {
      title: { text: 'Example Woodland Holdings', type: 'string' }
    })

    expect(header.title).toBe('Example Woodland Holdings')
    expect(header.summary).toEqual([])
  })

  test('marks the claims tab as the current one', () => {
    expect(page().tabs).toEqual([
      { text: 'Application data', href: '#', current: false },
      {
        text: 'Claims',
        href: '/grant-ops/grants/woodland/applications/WMP-1T9-RXN/claims',
        current: true
      },
      { text: 'Payments', href: '#', current: false }
    ])
  })

  test('escapes the tab hrefs', () => {
    const [, claims] = toClaimsPage('wood land', 'wood/1001', {
      banner,
      availableEntitlements: [],
      claimableEntitlements: [],
      claims: [],
      availableTabs: ['claims'],
      access: 'full'
    }).tabs

    expect(claims.href).toBe(
      '/grant-ops/grants/wood%20land/applications/wood%2F1001/claims'
    )
  })

  test('names the claims page itself', () => {
    expect(page().claimsHref).toBe(
      '/grant-ops/grants/woodland/applications/WMP-1T9-RXN/claims'
    )
  })

  test('turns a template into a row', () => {
    expect(page([template()]).entitlements).toEqual([
      {
        claimCode: 'ENT_CS_CAPITAL_PA3',
        name: 'PA3 Woodland Management Plan entitlement',
        type: 'Hectares',
        createdCount: 0,
        maxEntitlements: 1,
        canCreate: true,
        createHref:
          '/grant-ops/grants/woodland/applications/WMP-1T9-RXN/claims/new-entitlement/ENT_CS_CAPITAL_PA3#new-entitlement',
        unavailableReason: undefined
      }
    ])
  })

  test('turns a claimable entitlement into an awaiting claim row', () => {
    expect(
      page([template()], banner, [awaitingClaim()]).awaitingClaims
    ).toEqual([
      {
        entitlementId: 'entitlement-1',
        claimCode: 'ENT_CS_CAPITAL_PA3',
        description: 'Entitlement for Woodland Management Plan (PA3).',
        amount: '455,000 ha',
        changeHref:
          '/grant-ops/grants/woodland/applications/WMP-1T9-RXN/claims/entitlements/entitlement-1/change#change-entitlement'
      }
    ])
  })

  test('offers no change link for an item with a claim against it', () => {
    const [row] = page([template()], banner, [
      awaitingClaim({ canEdit: false })
    ]).awaitingClaims

    expect(row.changeHref).toBeUndefined()
  })

  test('uses the data field that has a unit', () => {
    const claimable = awaitingClaim({
      data: {
        actionCode: { value: 'PA3' },
        totalHectares: { value: 31 }
      }
    })

    expect(
      page([template()], banner, [claimable]).awaitingClaims[0].amount
    ).toBe('31 ha')
  })

  test('counts nothing created until the backend reports a count', () => {
    const [row] = page([template({ maxEntitlements: 3 })]).entitlements

    expect(row.createdCount).toBe(0)
    expect(row.maxEntitlements).toBe(3)
    expect(row.canCreate).toBe(true)
  })

  test('reports a count the backend gives', () => {
    const [row] = page([
      template({ createdCount: 2, maxEntitlements: 3 })
    ]).entitlements

    expect(row.createdCount).toBe(2)
    expect(row.canCreate).toBe(true)
  })

  test('withholds creation once the maximum is reached', () => {
    const [row] = page([
      template({ createdCount: 1, maxEntitlements: 1 })
    ]).entitlements

    expect(row.canCreate).toBe(false)
    expect(row.createHref).toBeUndefined()
    expect(row.unavailableReason).toBe('Maximum created')
  })

  test('escapes the create href', () => {
    const [row] = toClaimsPage('wood land', 'wood/1001', {
      banner,
      availableEntitlements: [template({ claimCode: 'ENT/PA3' })],
      claimableEntitlements: [],
      claims: [],
      availableTabs: ['claims'],
      access: 'full'
    }).entitlements

    expect(row.createHref).toBe(
      '/grant-ops/grants/wood%20land/applications/wood%2F1001/claims/new-entitlement/ENT%2FPA3#new-entitlement'
    )
  })
})

describe('toClaimsHref', () => {
  test('links to the claims page of the application', () => {
    expect(toClaimsHref('woodland', 'WMP-1T9-RXN')).toBe(
      '/grant-ops/grants/woodland/applications/WMP-1T9-RXN/claims'
    )
  })

  test('escapes the grant code and the application reference', () => {
    expect(toClaimsHref('wood land', 'wood/1001')).toBe(
      '/grant-ops/grants/wood%20land/applications/wood%2F1001/claims'
    )
  })
})

describe('the access GAS granted to the claims', () => {
  test('offers creating and changing items with full access', () => {
    const { entitlements, awaitingClaims } = accessPage('full')

    expect(entitlements[0].createHref).toBeDefined()
    expect(awaitingClaims[0].changeHref).toBeDefined()
  })

  test('offers neither creating nor changing items with view-only access', () => {
    const { entitlements, awaitingClaims } = accessPage('view-only')

    expect(entitlements[0].canCreate).toBe(false)
    expect(entitlements[0].createHref).toBeUndefined()
    expect(awaitingClaims[0].changeHref).toBeUndefined()
  })
})

describe('toTypeLabel', () => {
  test('names a known unit', () => {
    expect(toTypeLabel(template())).toBe('Hectares')
  })

  test('prefers the unit of a field the case officer fills in', () => {
    expect(
      toTypeLabel(
        template({
          fields: {
            fixedLength: {
              input: false,
              value: 10,
              unitType: 'decimal',
              unit: 'M'
            },
            area: {
              input: true,
              label: 'Area',
              unitType: 'decimal',
              unit: 'HA'
            }
          }
        })
      )
    ).toBe('Hectares')
  })

  test('falls back to the unit a definition names', () => {
    expect(
      toTypeLabel(
        template({
          fields: {
            trees: {
              input: true,
              label: 'Trees',
              unitType: 'decimal',
              unit: 'TREES'
            }
          }
        })
      )
    ).toBe('TREES')
  })

  test('has no type when no field carries a unit', () => {
    expect(
      toTypeLabel(
        template({
          fields: {
            reference: { input: true, label: 'Reference', unitType: 'string' }
          }
        })
      )
    ).toBeUndefined()
  })

  test('has no type when the template declares no fields', () => {
    expect(toTypeLabel(template({ fields: undefined }))).toBeUndefined()
  })
})

describe('the claimed section', () => {
  test('is empty when nothing has been submitted', () => {
    expect(page().claimed).toEqual([])
  })

  test('maps a submitted claim to its row', () => {
    expect(claimed([submittedClaim()])).toEqual([
      {
        name: 'PA3 Woodland Management Plan entitlement',
        clientClaimRef: 'WMP-EXAMPLE-002-C07',
        quantity: '23 ha',
        value: '£1,500',
        requiresApproval: 'No',
        approvalStatus: '',
        paymentStatus: 'Payment scheduled'
      }
    ])
  })

  test.each([
    [150000, '£1,500'],
    [4200, '£42'],
    [150050, '£1,500.50'],
    [1234567, '£12,345.67'],
    [0, '£0']
  ])('shows %i pence as %s', (totalClaimAmountPence, expected) => {
    const [row] = claimed([submittedClaim({ totalClaimAmountPence })])

    expect(row.value).toBe(expected)
  })

  test('leaves the value blank when the claim carries none', () => {
    const [row] = claimed([submittedClaim({ totalClaimAmountPence: null })])

    expect(row.value).toBe('')
  })

  test('shows the quantity against its unit, as the section above does', () => {
    const [row] = claimed([
      submittedClaim({ quantity: { value: 4550, unit: 'HA' } })
    ])

    expect(row.quantity).toBe('4,550 ha')
  })

  test('shows the number alone when the template carries no unit', () => {
    const [row] = claimed([
      submittedClaim({ quantity: { value: 23, unit: null } })
    ])

    expect(row.quantity).toBe('23')
  })

  test('leaves the quantity blank for a claim that measures nothing', () => {
    const [row] = claimed([submittedClaim({ quantity: null })])

    expect(row.quantity).toBe('')
  })

  // No claim carries an approval state yet, so the column is blank either way.
  test.each([
    [false, 'No'],
    [true, 'Yes']
  ])('reports requiresApproval %s as %s', (requiresApproval, expected) => {
    const [row] = claimed([submittedClaim({ requiresApproval })])

    expect(row.requiresApproval).toBe(expected)
    expect(row.approvalStatus).toBe('')
  })

  test('leaves the payment status blank until a payment exists', () => {
    const [row] = claimed([submittedClaim({ paymentScheduled: false })])

    expect(row.paymentStatus).toBe('')
  })

  test('keeps a claim held for approval out of payment', () => {
    const [row] = claimed([
      submittedClaim({ requiresApproval: true, paymentScheduled: false })
    ])

    expect(row.requiresApproval).toBe('Yes')
    expect(row.approvalStatus).toBe('')
    expect(row.paymentStatus).toBe('')
  })

  test('maps every submitted claim', () => {
    const rows = claimed([
      submittedClaim(),
      submittedClaim({
        clientClaimRef: 'WMP-EXAMPLE-002-C08',
        paymentScheduled: false
      })
    ])

    expect(rows.map((row) => row.clientClaimRef)).toEqual([
      'WMP-EXAMPLE-002-C07',
      'WMP-EXAMPLE-002-C08'
    ])
    expect(rows.map((row) => row.paymentStatus)).toEqual([
      'Payment scheduled',
      ''
    ])
  })
})
