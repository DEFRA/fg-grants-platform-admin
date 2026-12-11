import type {
  ComponentNode,
  DayMonthValue,
  ParameterOption,
  ParameterValue,
  ParameterValues,
  RequirementParameter
} from '../use-cases/get-requirements.use-case.ts'
import { incompleteWording } from '../view-models/requirement-format.view-model.ts'
import { isAcceptedValue } from './requirement-value.ts'

export interface RequirementTemplateText {
  components: ComponentNode[]
  parameters: Record<string, RequirementParameter>
}

type Node = Record<string, unknown>

const placeholder = /\{\{([a-zA-Z]\w*)\}\}/g

const months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

const isEmpty = (value: ParameterValue | undefined): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  (Array.isArray(value) && value.length === 0)

const isGiven = (
  parameter: RequirementParameter,
  value: ParameterValue | undefined
): boolean =>
  !isEmpty(value) && isAcceptedValue(parameter, value as ParameterValue)

const formatDate = (value: string): string => {
  const [year, month, day] = value.split('-').map(Number)

  return `${day} ${months[month - 1]} ${year}`
}

const formatDayMonth = ({ day, month }: DayMonthValue): string =>
  `${day} ${months[Number(month) - 1]}`

const findOption = (
  { options = [] }: RequirementParameter,
  value: unknown
): ParameterOption | undefined =>
  options.find((option) => option.value === value)

/** As GAS joins a selection: `a and b`, `a, b and c`; a template's `separator` alone is used before the last one too. */
const joinSelection = (
  texts: string[],
  { separator, lastSeparator }: RequirementParameter
): string =>
  texts.length < 2
    ? texts.join('')
    : `${texts.slice(0, -1).join(separator ?? ', ')}${lastSeparator ?? separator ?? ' and '}${texts.at(-1)}`

const inOptionOrder = (parameter: RequirementParameter, value: unknown) =>
  (parameter.options ?? []).filter(
    (option) => Array.isArray(value) && value.includes(option.value)
  )

type Format = (parameter: RequirementParameter, value: ParameterValue) => string

const formats: Record<RequirementParameter['type'], Format> = {
  text: (_parameter, value) => String(value).replace(/\r\n?/g, '\n').trim(),
  textarea: (_parameter, value) => String(value).replace(/\r\n?/g, '\n').trim(),
  number: (_parameter, value) => String(value),
  date: (_parameter, value) => formatDate(String(value)),
  dayMonth: (_parameter, value) => formatDayMonth(value as DayMonthValue),
  select: (parameter, value) => {
    const { text, label } = findOption(parameter, value) as ParameterOption

    return text ?? label
  },
  multiselect: (parameter, value) =>
    joinSelection(
      inOptionOrder(parameter, value).map(({ text = '' }) => text),
      parameter
    )
}

const normaliseWhitespace = (text: string): string =>
  text
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')

const expand = (
  parameter: RequirementParameter,
  value: ParameterValue | undefined,
  values: ParameterValues
): string => {
  if (!isGiven(parameter, value)) {
    return ''
  }

  const option = findOption(parameter, value)
  const text = option?.parameters
    ? interpolateText(option.text ?? '', option.parameters, values)
    : formats[parameter.type](parameter, value as ParameterValue)

  return `${parameter.prefix ?? ''}${text}${parameter.suffix ?? ''}`
}

/** Each placeholder replaced once, so an option's wording is read for its own placeholders only. */
const interpolateText = (
  text: string,
  parameters: Record<string, RequirementParameter>,
  values: ParameterValues
): string =>
  normaliseWhitespace(
    text.replace(placeholder, (token, key: string) => {
      const parameter = parameters[key]

      return parameter ? expand(parameter, values[key], values) : token
    })
  )

const interpolate = (
  value: unknown,
  fill: (text: string) => string
): unknown => {
  if (typeof value === 'string') {
    return fill(value)
  }

  if (Array.isArray(value)) {
    return value.map((item) => interpolate(item, fill))
  }

  return value !== null && typeof value === 'object'
    ? Object.fromEntries(
        Object.entries(value).map(([key, item]) => [
          key,
          interpolate(item, fill)
        ])
      )
    : value
}

const childKeys = ['items', 'components', 'content', 'summaryItems']

const inlineComponents = new Set(['text', 'url', 'line-break'])

const textOf = (value: unknown): string | undefined =>
  typeof value === 'string'
    ? value
    : ((value as Node | undefined)?.text as string | undefined)

const isInline = (node: Node) =>
  node.component === undefined || inlineComponents.has(node.component as string)

const inlineText = (node: Node): string => {
  if (node.component === 'line-break') {
    return '\n'
  }

  return node.component === 'url'
    ? `${node.text} (${node.href})`
    : flattenNode(node)
}

const joinInline = (nodes: Node[]): string =>
  normaliseWhitespace(nodes.map(inlineText).join(' '))

const joinBlocks = (blocks: Array<string | undefined>): string =>
  blocks.filter((block) => block !== undefined && block !== '').join('\n\n')

const listLines = (node: Node, marker: (index: number) => string): string =>
  (node.items as Node[])
    .map((item, index) => `${marker(index)}${joinInline([item])}`)
    .join('\n')

const tableLines = ({ head, rows = [] }: Node): string =>
  [head, ...(rows as unknown[])]
    .filter(Array.isArray)
    .map((row) => row.map(textOf).join(' | '))
    .join('\n')

const rowLines = ({ rows = [] }: Node): string =>
  (rows as Node[])
    .map(
      (row) => `${textOf(row.label ?? row.key)}: ${textOf(row.value ?? row)}`
    )
    .join('\n')

const childBlocks = (children: Node[]): string[] =>
  children.every(isInline) ? [joinInline(children)] : children.map(flattenNode)

const sectionBlocks = (node: Node): Array<string | undefined> =>
  node.component === 'accordion'
    ? (node.items as Node[]).flatMap((section) => [
        textOf(section.heading),
        ...((section.content as Node[] | undefined) ?? []).map(flattenNode)
      ])
    : childKeys
        .filter((key) => key !== 'summaryItems' && Array.isArray(node[key]))
        .flatMap((key) => childBlocks(node[key] as Node[]))

const blockText = (node: Node): string =>
  joinBlocks([
    textOf(node.title),
    textOf(node.text),
    Array.isArray(node.summaryItems)
      ? joinInline(node.summaryItems as Node[])
      : undefined,
    ...sectionBlocks(node)
  ])

const flatteners: Record<string, (node: Node) => string> = {
  url: inlineText,
  'line-break': () => '',
  'unordered-list': (node) => listLines(node, () => '- '),
  'ordered-list': (node) => listLines(node, (index) => `${index + 1}. `),
  table: tableLines,
  'summary-list': rowLines,
  'description-list': rowLines
}

const flattenNode = (node: Node): string =>
  (flatteners[node.component as string] ?? blockText)(node)

const areComplete = (
  parameters: Record<string, RequirementParameter>,
  values: ParameterValues
): boolean =>
  Object.entries(parameters).every(([key, parameter]) => {
    const value = values[key]

    return isEmpty(value)
      ? !parameter.required
      : isGiven(parameter, value) &&
          areComplete(findOption(parameter, value)?.parameters ?? {}, values)
  })

const toCompleteText = (
  { components, parameters }: RequirementTemplateText,
  values: ParameterValues
): string =>
  joinBlocks(
    (
      interpolate(components, (text) =>
        interpolateText(text, parameters, values)
      ) as Node[]
    ).map(flattenNode)
  )

/** Words a template as GAS does, so the form can preview it; GAS's own text is what is saved. */
export const toRequirementText = (
  { components, parameters }: RequirementTemplateText,
  values: ParameterValues
): string =>
  areComplete(parameters, values)
    ? toCompleteText({ components, parameters }, values)
    : incompleteWording
