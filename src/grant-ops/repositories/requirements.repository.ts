import Boom from '@hapi/boom'
import Joi from 'joi'

import { getFromGas, postToGas, putToGas } from '../../common/gas.ts'
import type { Banner } from './claims.repository.ts'

export type RequirementsAccess = 'full' | 'view-only'

export type ParameterType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'dayMonth'
  | 'select'
  | 'multiselect'

export interface ParameterOption {
  value: string
  label: string
  text?: string
  /** Depth 1: a nested parameter is never a select or multiselect with parameters of its own. */
  parameters?: Record<string, RequirementParameter>
}

export interface DayMonthValue {
  day: number | string
  month: number | string
}

/** As GAS stores it; a value GPA could not read as its type goes as typed, for GAS to refuse. */
export type ParameterValue = string | number | string[] | DayMonthValue | null

export type ParameterValues = Record<string, ParameterValue>

export interface RequirementParameter {
  type: ParameterType
  label: string
  hint?: string
  required?: boolean
  defaultValue?: ParameterValue
  prefix?: string
  suffix?: string
  unit?: string
  min?: number | string
  max?: number | string
  decimalPlaces?: number
  minLength?: number
  maxLength?: number
  pattern?: string
  minSelected?: number
  maxSelected?: number
  separator?: string
  lastSeparator?: string
  options?: ParameterOption[]
}

export interface ComponentNode {
  component: string
  [property: string]: unknown
}

export type ScopeLevel = 'agreement' | 'action' | 'item'

export interface RequirementTemplateDefinition {
  components: ComponentNode[]
  parameters: Record<string, RequirementParameter>
}

export interface SubjectChoice {
  ref: string
  text: string
}

export type RequirementStatus =
  'incomplete' | 'removed' | 'added' | 'tailored' | 'complete'

export type RequirementChangeAction =
  'edited' | 'added' | 'removed' | 'restored' | 'split'

export interface WordingSide {
  incomplete: boolean
  text: string | null
}

export interface RequirementHistoryEntry {
  action: RequirementChangeAction
  actorName: string
  at: string
  subjectPlaces: string | null
  wording: {
    changed: boolean
    before: WordingSide | null
    after: WordingSide | null
  }
  note: string | null
}

export interface ActorAt {
  actorName: string
  at: string
}

export interface SubjectNoun {
  one: string
  other: string
}

export interface RequirementsAgreement {
  agreementNumber: string
  state: string
  requirementsEditable: boolean
}

export interface RequirementsChromeAnswer {
  banner: Banner
  access: RequirementsAccess
  availableTabs: string[]
}

export interface RequirementsShell extends RequirementsChromeAnswer {
  editable: boolean
}

export type Grouping = 'category' | 'subject'

export type Show = 'all' | 'incomplete' | 'tailored' | 'added' | 'removed'

export interface RequirementRow {
  id: string
  name: string
  hint: string
  status: RequirementStatus
}

export interface RequirementGroup {
  heading: string
  rows: RequirementRow[]
}

export interface GateItem {
  id: string
  name: string
  subjectsShort: string
  missingCount: number
}

export interface RequirementsGate {
  incompleteCount: number
  items: GateItem[]
}

/** The requirement a removed one has been added again as, which stops it being restored. */
export interface AddedAgain {
  requirementId: string
  subjectPlaces: string
}

export interface BannerRequirement {
  id: string
  title: string
  text: string | null
  subjectCount: number
  subjectsShort: string
  subjectPlaces: string
  splitValues: string | null
  lastChange: ActorAt | null
  removal: ActorAt | null
  latestRestoral: (ActorAt & { partial: boolean }) | null
  addedAgain: AddedAgain | null
}

export interface RequirementsOverview extends RequirementsChromeAnswer {
  agreement: RequirementsAgreement | null
  canAdd: boolean
  /** The one noun the grant gives every kind of subject; null when it gives them different nouns, or none. */
  subjectNoun: SubjectNoun | null
  viewCounts: Record<Show, number>
  groups: RequirementGroup[]
  gate: RequirementsGate | null
  changeCount: number
  requirements: BannerRequirement[]
}

/** The reason box a change asks for, as GAS words it; null where the change asks for none. */
export interface ReasonField {
  label: string
  hint: string | null
}

export interface AddChoicePage extends RequirementsShell {
  templates: Array<{ code: string; name: string; hint: string | null }>
  skipChoice: boolean
}

export interface AddTemplatePage extends RequirementsShell {
  offersChoice: boolean
  template: {
    title: string
    scopeLevel: ScopeLevel
    subjectNoun: SubjectNoun
    subjectChoices: SubjectChoice[]
    /** Its wording from its default values; null while a required one has none. */
    text: string | null
  }
  templateDefinition: RequirementTemplateDefinition
  reason: ReasonField | null
}

export interface RequirementChange {
  requirementId: string
  name: string
  appliesTo: string
  entry: RequirementHistoryEntry
}

export interface RequirementChangesPage extends RequirementsChromeAnswer {
  count: number
  page: number
  pageCount: number
  changes: RequirementChange[]
}

export interface RequirementView {
  id: string
  revision: number
  referenceCode: string | null
  categoryLabel: string
  title: string
  name: string
  status: RequirementStatus
  editable: boolean
  parameterValues: ParameterValues
  text: string | null
  missingParameterKeys: string[]
  appliesTo: string
  subjectNoun: SubjectNoun
  subjectChoices: SubjectChoice[]
  lastChange: ActorAt | null
  removal: ActorAt | null
  history: RequirementHistoryEntry[]
  originalText: string | null
  canEdit: boolean
  canRemove: boolean
  canRemoveSome: boolean
  canRestore: boolean
  addedAgain: AddedAgain | null
  canSplit: boolean
}

export type RequirementDetailChange = 'edit' | 'split' | 'remove' | 'restore'

export interface RequirementDetail extends RequirementsShell {
  requirement: RequirementView
  templateDefinition: RequirementTemplateDefinition
  reasons: Record<RequirementDetailChange, ReasonField | null>
}

export interface ApplicationRef {
  code: string
  clientRef: string
}

export interface RequirementRef extends ApplicationRef {
  requirementId: string
}

export interface RequirementEdit extends RequirementRef {
  revision: number
  parameterValues: ParameterValues
  note: string | null
}

export interface RequirementAddition extends ApplicationRef {
  templateCode: string
  subjectRefs: string[]
  parameterValues: ParameterValues
  note: string | null
}

export interface RequirementSplit extends RequirementRef {
  revision: number
  subjectRefs: string[]
  parameterValues: ParameterValues
  note: string | null
}

export interface RequirementInclusion extends RequirementRef {
  revision: number
  note: string | null
}

export interface RequirementRemoval extends RequirementInclusion {
  subjectRefs: string[] | null
}

export interface RequirementWritten {
  requirementId: string
}

export interface RequirementEdited extends RequirementWritten {
  changed: boolean
}

export interface RequirementRemoved extends RequirementWritten {
  removedRequirementId?: string
}

export interface RequirementSplitWritten extends RequirementWritten {
  splitRequirementId: string
}

const accessSchema = Joi.object({
  access: Joi.string().valid('full', 'view-only').required()
})
  .unknown(true)
  .required()

/** GAS always says the operator's access; an answer without it breaks the contract and is never read as some access. */
const withValidAccess = <T extends { access: RequirementsAccess }>(
  answer: T
): T => {
  if (accessSchema.validate(answer, { convert: false }).error) {
    throw Boom.badGateway('GAS returned requirements without a valid access')
  }

  return answer
}

export interface FieldRefusal {
  field: string
  message: string
}

export interface RequirementRefusalDetail<P> {
  fieldErrors: FieldRefusal[]
  page: P
  mergedText?: string | null
  mergedValues?: ParameterValues
}

type RequirementRefusalBody<P> = Partial<RequirementRefusalDetail<P>>

/** A template GAS refused to add, as it names it, with why; what its subjects are called only when every one is already covered. */
export type NotAddableTemplate = { title: string } & (
  | { reason: 'already-included' | 'not-applicable'; subjectNoun: null }
  | { reason: 'all-subjects-covered'; subjectNoun: SubjectNoun }
)

export const readNotAddableTemplate = (
  body: unknown
): NotAddableTemplate | null =>
  (body as { template?: NotAddableTemplate } | null)?.template ?? null

export const readRequirementRefusal = <
  P extends { access: RequirementsAccess }
>(
  body: unknown
): RequirementRefusalDetail<P> | null => {
  const {
    fieldErrors = [],
    page,
    mergedText,
    mergedValues
  } = (body ?? {}) as RequirementRefusalBody<P>

  return page
    ? { fieldErrors, page: withValidAccess(page), mergedText, mergedValues }
    : null
}

const requirementsPath = ({ code, clientRef }: ApplicationRef) =>
  `/grant-admin/grants/${encodeURIComponent(code)}/applications/${encodeURIComponent(clientRef)}/requirements`

const requirementPath = (ref: RequirementRef) =>
  `${requirementsPath(ref)}/${encodeURIComponent(ref.requirementId)}`

const withNote = (note: string | null) => (note ? { note } : {})

export const findAddChoice = async (
  ref: ApplicationRef
): Promise<AddChoicePage> =>
  withValidAccess(
    await getFromGas<AddChoicePage>(`${requirementsPath(ref)}/add`)
  )

export const findAddTemplate = async ({
  templateCode,
  ...ref
}: ApplicationRef & { templateCode: string }): Promise<AddTemplatePage> =>
  withValidAccess(
    await getFromGas<AddTemplatePage>(
      `${requirementsPath(ref)}/add/${encodeURIComponent(templateCode)}`
    )
  )

export const findRequirementsView = async (
  ref: ApplicationRef,
  { grouping, show }: { grouping: Grouping; show: Show }
): Promise<RequirementsOverview> =>
  withValidAccess(
    await getFromGas<RequirementsOverview>(
      `${requirementsPath(ref)}/views/${grouping}/${show}`
    )
  )

export const findRequirementChanges = async (
  ref: ApplicationRef,
  page: number
): Promise<RequirementChangesPage> =>
  withValidAccess(
    await getFromGas<RequirementChangesPage>(
      `${requirementsPath(ref)}/changes/${page}`
    )
  )

export const findRequirement = async (
  ref: RequirementRef
): Promise<RequirementDetail> =>
  withValidAccess(await getFromGas<RequirementDetail>(requirementPath(ref)))

export const editRequirement = async ({
  revision,
  parameterValues,
  note,
  ...ref
}: RequirementEdit): Promise<RequirementEdited> =>
  putToGas<RequirementEdited>(requirementPath(ref), {
    payload: { revision, parameterValues, ...withNote(note) }
  })

export const addRequirement = async ({
  templateCode,
  subjectRefs,
  parameterValues,
  note,
  ...ref
}: RequirementAddition): Promise<RequirementWritten> =>
  postToGas<RequirementWritten>(requirementsPath(ref), {
    payload: { templateCode, subjectRefs, parameterValues, ...withNote(note) }
  })

export const splitRequirement = async ({
  revision,
  subjectRefs,
  parameterValues,
  note,
  ...ref
}: RequirementSplit): Promise<RequirementSplitWritten> =>
  postToGas<RequirementSplitWritten>(`${requirementPath(ref)}/split`, {
    payload: { revision, subjectRefs, parameterValues, ...withNote(note) }
  })

export const removeRequirement = async ({
  revision,
  subjectRefs,
  note,
  ...ref
}: RequirementRemoval): Promise<RequirementRemoved> =>
  postToGas<RequirementRemoved>(`${requirementPath(ref)}/remove`, {
    payload: {
      revision,
      ...(subjectRefs ? { subjectRefs } : {}),
      ...withNote(note)
    }
  })

export const restoreRequirement = async ({
  revision,
  note,
  ...ref
}: RequirementInclusion): Promise<RequirementWritten> =>
  postToGas<RequirementWritten>(`${requirementPath(ref)}/restore`, {
    payload: { revision, ...withNote(note) }
  })
