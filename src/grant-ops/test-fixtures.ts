import type {
  AddChoicePage,
  AddTemplatePage,
  BannerRequirement,
  RequirementChangesPage,
  RequirementDetail,
  RequirementView,
  RequirementParameter,
  RequirementsOverview,
  RequirementTemplateDefinition
} from './use-cases/get-requirements.use-case.ts'

export const requirementsBanner = {
  title: { text: 'Example Farm Partnership', type: 'string' },
  summary: {
    reference: { label: 'Reference', text: 'EGR-2026-00142', type: 'string' },
    sbi: { label: 'SBI', text: '900000101', type: 'string' }
  }
}

export const deliveryParameters: Record<string, RequirementParameter> = {
  windowStart: {
    type: 'dayMonth',
    label: 'Earliest start date',
    required: true
  },
  windowEnd: {
    type: 'dayMonth',
    label: 'Latest finish date',
    hint: 'For example, 31 May',
    required: true
  },
  minimumUnits: {
    type: 'number',
    label: 'Minimum output',
    unit: 'units',
    required: true,
    min: 1,
    max: 500,
    decimalPlaces: 0
  },
  siteNote: {
    type: 'text',
    label: 'Site qualifier (optional)',
    required: false,
    prefix: ', ',
    maxLength: 200
  }
}

export const deliveryTemplate = (
  overrides: Partial<RequirementTemplateDefinition> = {}
): RequirementTemplateDefinition => ({
  components: [
    {
      component: 'paragraph',
      text: 'Complete activity ACT1 between {{windowStart}} and {{windowEnd}} with a minimum output of {{minimumUnits}} units{{siteNote}}.'
    }
  ],
  parameters: deliveryParameters,
  ...overrides
})

const deliveryText =
  'Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units.'

const wholeAgreement = {
  appliesTo: 'Whole agreement',
  subjectNoun: { one: 'parcel', other: 'parcels' },
  subjectChoices: []
}

export const requirementItem = (
  overrides: Partial<RequirementView> = {}
): RequirementView => ({
  id: 'requirement:2',
  revision: 2,
  referenceCode: 'C12',
  categoryLabel: 'Activity management',
  title: 'ACT1 delivery window and minimum output',
  name: 'C12 ACT1 delivery window and minimum output',
  status: 'tailored',
  editable: true,
  parameterValues: {
    windowStart: { day: 1, month: 3 },
    windowEnd: { day: 31, month: 5 },
    minimumUnits: 25
  },
  text: deliveryText,
  missingParameterKeys: [],
  appliesTo:
    'ACT1 Standard funded activity, parcels SX1000 0001 and SX1000 0003',
  subjectNoun: { one: 'parcel', other: 'parcels' },
  subjectChoices: [
    { ref: 'action:1', text: 'Parcel SX1000 0001' },
    { ref: 'action:3', text: 'Parcel SX1000 0003' }
  ],
  lastChange: { actorName: 'Alex Example', at: '2026-12-04T14:22:10.000Z' },
  removal: null,
  addedAgain: null,
  history: [
    {
      action: 'edited',
      actorName: 'Alex Example',
      at: '2026-12-04T14:22:10.000Z',
      subjectPlaces: null,
      wording: {
        changed: true,
        before: { incomplete: true, text: null },
        after: { incomplete: false, text: deliveryText }
      },
      note: 'Confirmed after the technical assessment.'
    }
  ],
  originalText: 'Complete activity ACT1 between 1 March and 31 May.',
  canEdit: true,
  canRemove: false,
  canRemoveSome: false,
  canRestore: false,
  canSplit: true,
  ...overrides
})

export const recordKeeping = requirementItem({
  id: 'requirement:1',
  revision: 1,
  referenceCode: 'G1',
  categoryLabel: 'General conditions',
  title: 'Keep delivery records',
  name: 'G1 Keep delivery records',
  status: 'complete',
  ...wholeAgreement,
  editable: false,
  parameterValues: {},
  text: 'You must keep invoices and delivery records for the length of the agreement:\n\n- invoices\n- dated photographs',
  lastChange: null,
  history: [],
  originalText: null,
  canEdit: false,
  canSplit: false
})

export const incompleteOutcome = requirementItem({
  id: 'requirement:3',
  revision: 1,
  referenceCode: null,
  categoryLabel: 'Expected outcomes',
  title: 'Expected outcome by target year',
  name: 'Expected outcome by target year',
  status: 'incomplete',
  appliesTo: 'ACT1 Standard funded activity, parcel SX1000 0001',
  subjectChoices: [{ ref: 'action:1', text: 'Parcel SX1000 0001' }],
  missingParameterKeys: ['windowStart', 'minimumUnits'],
  parameterValues: {},
  text: null,
  lastChange: null,
  history: [],
  originalText: null,
  canSplit: false
})

const progressPhotographs = 'You must send progress photographs.'

export const removedSpecial = requirementItem({
  id: 'requirement:4',
  revision: 2,
  referenceCode: null,
  categoryLabel: 'Special conditions',
  title: 'Additional special condition',
  name: 'Additional special condition',
  status: 'removed',
  ...wholeAgreement,
  parameterValues: { conditionText: progressPhotographs },
  text: progressPhotographs,
  removal: { actorName: 'Sam Example', at: '2026-12-05T09:05:00.000Z' },
  history: [
    {
      action: 'removed',
      actorName: 'Sam Example',
      at: '2026-12-05T09:05:00.000Z',
      subjectPlaces: null,
      wording: {
        changed: true,
        before: { incomplete: false, text: progressPhotographs },
        after: null
      },
      note: null
    },
    {
      action: 'added',
      actorName: 'Sam Example',
      at: '2026-12-05T09:00:00.000Z',
      subjectPlaces: null,
      wording: {
        changed: true,
        before: null,
        after: { incomplete: false, text: progressPhotographs }
      },
      note: 'Added after the site visit.'
    }
  ],
  originalText: null,
  canEdit: false,
  canSplit: false,
  canRemove: false,
  canRestore: true
})

export const bannerRequirement = (
  overrides: Partial<BannerRequirement> = {}
): BannerRequirement => ({
  id: 'requirement:2',
  title: 'ACT1 delivery window and minimum output',
  text: deliveryText,
  subjectCount: 2,
  subjectsShort: 'ACT1 on parcels SX1000 0001 and SX1000 0003',
  subjectPlaces: 'parcels SX1000 0001 and SX1000 0003',
  splitValues: null,
  lastChange: { actorName: 'Alex Example', at: '2026-12-04T14:22:10.000Z' },
  removal: null,
  latestRestoral: null,
  addedAgain: null,
  ...overrides
})

const wholeAgreementBanner = {
  subjectCount: 0,
  subjectsShort: 'the whole agreement',
  subjectPlaces: 'the whole agreement'
}

export const removedBanner = bannerRequirement({
  id: 'requirement:4',
  title: 'Additional special condition',
  text: progressPhotographs,
  ...wholeAgreementBanner,
  removal: removedSpecial.removal
})

const bannerRequirements: BannerRequirement[] = [
  bannerRequirement({
    id: 'requirement:1',
    title: 'Keep delivery records',
    text: recordKeeping.text,
    ...wholeAgreementBanner,
    lastChange: null
  }),
  bannerRequirement(),
  bannerRequirement({
    id: 'requirement:3',
    title: 'Expected outcome by target year',
    text: null,
    subjectCount: 1,
    subjectsShort: 'ACT1 on parcel SX1000 0001',
    subjectPlaces: 'parcel SX1000 0001',
    lastChange: null
  }),
  removedBanner
]

export const specialTemplate = (): RequirementTemplateDefinition => ({
  components: [
    { component: 'heading', level: 4, text: '{{conditionHeading}}' },
    { component: 'paragraph', text: '{{conditionText}}' }
  ],
  parameters: {
    conditionHeading: {
      type: 'text',
      label: 'Condition heading',
      required: true,
      maxLength: 120
    },
    conditionText: {
      type: 'textarea',
      label: 'Condition wording',
      hint: 'Write in plain English, addressed to the agreement holder.',
      required: true,
      minLength: 10,
      maxLength: 2000
    }
  }
})

export const bufferTemplate = (): RequirementTemplateDefinition => ({
  components: [
    {
      component: 'paragraph',
      text: 'Keep an uncropped margin of {{marginWidth}} metres, grazed by {{livestock}}.'
    }
  ],
  parameters: {
    marginWidth: {
      type: 'number',
      label: 'Margin width',
      unit: 'metres',
      required: true,
      defaultValue: 6,
      min: 2,
      max: 24
    },
    livestock: {
      type: 'multiselect',
      label: 'Livestock allowed',
      required: true,
      separator: ', ',
      lastSeparator: ' and ',
      options: [
        { value: 'CATTLE', label: 'Cattle', text: 'cattle' },
        { value: 'SHEEP', label: 'Sheep', text: 'sheep' },
        { value: 'PONIES', label: 'Native ponies', text: 'native ponies' }
      ]
    }
  }
})

const chrome = {
  banner: requirementsBanner,
  access: 'full' as const,
  availableTabs: ['claims', 'requirements'],
  editable: true
}

export const defaultReason = {
  label: 'Reason for change (optional)',
  hint: null
}

export const mandatoryReason = {
  label: 'Explain this change',
  hint: 'You must include an explanation for auditing purposes.'
}

export const addChoicePage = (
  overrides: Partial<AddChoicePage> = {}
): AddChoicePage => ({
  ...chrome,
  templates: [
    {
      code: 'ACT1_BUFFER',
      name: 'C20 ACT1 buffer strip',
      hint: 'Add this where a parcel needs an uncropped margin.'
    },
    {
      code: 'SPECIAL_CONDITION',
      name: 'Additional special condition',
      hint: 'Add this for a condition agreed during assessment.'
    }
  ],
  skipChoice: false,
  ...overrides
})

export const bufferChoices = [
  {
    ref: 'action:1',
    text: 'ACT1 Standard funded activity, parcel SX1000 0001'
  },
  { ref: 'action:3', text: 'ACT1 Standard funded activity, parcel SX1000 0003' }
]

export const bufferPage = (
  overrides: Partial<AddTemplatePage> = {}
): AddTemplatePage => ({
  ...chrome,
  offersChoice: true,
  template: {
    title: 'ACT1 buffer strip',
    scopeLevel: 'action',
    subjectNoun: { one: 'parcel', other: 'parcels' },
    subjectChoices: bufferChoices,
    text: null
  },
  templateDefinition: bufferTemplate(),
  reason: defaultReason,
  ...overrides
})

export const specialPage = (): AddTemplatePage => ({
  ...chrome,
  offersChoice: true,
  template: {
    title: 'Additional special condition',
    scopeLevel: 'agreement',
    subjectNoun: { one: 'parcel', other: 'parcels' },
    subjectChoices: [],
    text: null
  },
  templateDefinition: specialTemplate(),
  reason: defaultReason
})

export const requirementsOverview = (
  overrides: Partial<RequirementsOverview> = {}
): RequirementsOverview => ({
  banner: requirementsBanner,
  access: 'full',
  availableTabs: ['claims', 'requirements'],
  agreement: {
    agreementNumber: 'AGR900000001',
    state: 'draft',
    requirementsEditable: true
  },
  canAdd: true,
  subjectNoun: { one: 'parcel', other: 'parcels' },
  viewCounts: { all: 4, incomplete: 1, tailored: 1, added: 0, removed: 1 },
  groups: [
    {
      heading: 'General conditions',
      rows: [
        {
          id: 'requirement:1',
          name: 'G1 Keep delivery records',
          hint: 'Whole agreement',
          status: 'complete'
        }
      ]
    },
    {
      heading: 'Activity management',
      rows: [
        {
          id: 'requirement:2',
          name: 'C12 ACT1 delivery window and minimum output',
          hint: 'ACT1 Standard funded activity, parcels SX1000 0001 and SX1000 0003',
          status: 'tailored'
        }
      ]
    },
    {
      heading: 'Expected outcomes',
      rows: [
        {
          id: 'requirement:3',
          name: 'Expected outcome by target year',
          hint: 'ACT1 Standard funded activity, parcel SX1000 0001',
          status: 'incomplete'
        }
      ]
    },
    {
      heading: 'Special conditions',
      rows: [
        {
          id: 'requirement:4',
          name: 'Additional special condition',
          hint: 'Whole agreement',
          status: 'removed'
        }
      ]
    }
  ],
  gate: {
    incompleteCount: 1,
    items: [
      {
        id: 'requirement:3',
        name: 'Expected outcome by target year',
        subjectsShort: 'ACT1 on parcel SX1000 0001',
        missingCount: 2
      }
    ]
  },
  changeCount: 3,
  requirements: bannerRequirements,
  ...overrides
})

export const requirementDetail = (
  overrides: Partial<RequirementDetail> = {}
): RequirementDetail => ({
  ...chrome,
  requirement: requirementItem(),
  templateDefinition: deliveryTemplate(),
  reasons: {
    edit: defaultReason,
    split: defaultReason,
    remove: defaultReason,
    restore: defaultReason
  },
  ...overrides
})

export const requirementChangesPage = (
  overrides: Partial<RequirementChangesPage> = {}
): RequirementChangesPage => ({
  banner: requirementsBanner,
  access: 'full',
  availableTabs: ['claims', 'requirements'],
  count: 3,
  page: 1,
  pageCount: 1,
  changes: [
    ...removedSpecial.history.map((entry) => ({
      requirementId: removedSpecial.id,
      name: 'Additional special condition',
      appliesTo: removedSpecial.appliesTo,
      entry
    })),
    ...requirementItem().history.map((entry) => ({
      requirementId: 'requirement:2',
      name: 'C12 ACT1 delivery window and minimum output',
      appliesTo: requirementItem().appliesTo,
      entry
    }))
  ],
  ...overrides
})
