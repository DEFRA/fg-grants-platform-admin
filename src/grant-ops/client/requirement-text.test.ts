import type {
  ComponentNode,
  RequirementParameter
} from '../use-cases/get-requirements.use-case.ts'
import { everyTypeTemplate } from '../template-fixtures.ts'
import { deliveryTemplate } from '../test-fixtures.ts'
import { toRequirementText } from './requirement-text.ts'

const textOf = (
  components: ComponentNode[],
  parameters: Record<string, RequirementParameter> = {},
  values = {}
) => toRequirementText({ components, parameters }, values)

const sentence = (parameter: RequirementParameter, value: unknown) =>
  textOf(
    [{ component: 'paragraph', text: 'Value: {{value}}.' }],
    { value: parameter },
    value === undefined ? {} : { value }
  )

describe('requirement text view model', () => {
  test('words a template with its values', () => {
    expect(
      toRequirementText(deliveryTemplate(), {
        windowStart: { day: 1, month: 3 },
        windowEnd: { day: 31, month: 5 },
        minimumUnits: 25
      })
    ).toBe(
      'Complete activity ACT1 between 1 March and 31 May with a minimum output of 25 units.'
    )
  })

  test('has no wording while a required value is missing', () => {
    expect(toRequirementText(deliveryTemplate(), {})).toBe('Not complete yet.')
    expect(
      toRequirementText(deliveryTemplate(), {
        windowStart: { day: 1, month: 3 },
        windowEnd: { day: 31, month: 5 },
        minimumUnits: null
      })
    ).toBe('Not complete yet.')
  })

  test('leaves out an optional value not given, prefix and all', () => {
    expect(
      sentence(
        { type: 'text', label: 'Note', required: false, prefix: ', ' },
        ''
      )
    ).toBe('Value: .')
  })

  test('adds the prefix and suffix around a value that is given', () => {
    expect(
      sentence(
        { type: 'text', label: 'Note', prefix: '(', suffix: ')' },
        'north field'
      )
    ).toBe('Value: (north field).')
  })

  test('trims text and keeps its line breaks', () => {
    expect(
      sentence({ type: 'textarea', label: 'Details' }, '  first\r\nsecond  ')
    ).toBe('Value: first\nsecond.')
  })

  test('writes a number as given', () => {
    expect(sentence({ type: 'number', label: 'Amount' }, 12.5)).toBe(
      'Value: 12.5.'
    )
  })

  test('writes a date in words', () => {
    expect(sentence({ type: 'date', label: 'Start' }, '2027-05-15')).toBe(
      'Value: 15 May 2027.'
    )
  })

  test('writes a day and month in words', () => {
    expect(
      sentence({ type: 'dayMonth', label: 'Yearly' }, { day: 1, month: 8 })
    ).toBe('Value: 1 August.')
  })

  test('has no wording while any value is one GAS would refuse', () => {
    expect(
      sentence({ type: 'date', label: 'Start', required: true }, '2027-02-30')
    ).toBe('Not complete yet.')
    expect(
      sentence({ type: 'date', label: 'Start', required: true }, '2027--03')
    ).toBe('Not complete yet.')
    expect(
      sentence(
        { type: 'dayMonth', label: 'Yearly', required: true },
        { day: 30, month: 2 }
      )
    ).toBe('Not complete yet.')
    expect(
      sentence({ type: 'dayMonth', label: 'Yearly' }, { day: 1, month: 13 })
    ).toBe('Not complete yet.')
    expect(
      sentence({ type: 'number', label: 'Amount', required: true }, 'twelve')
    ).toBe('Not complete yet.')
    expect(
      sentence({ type: 'dayMonth', label: 'Yearly' }, { day: 29, month: 2 })
    ).toBe('Value: 29 February.')
  })

  test('writes a select option by its text, or its label without one', () => {
    const parameter: RequirementParameter = {
      type: 'select',
      label: 'Cover',
      options: [
        { value: 'FULL', label: 'Full', text: 'full cover' },
        { value: 'PART', label: 'Part' }
      ]
    }

    expect(sentence(parameter, 'FULL')).toBe('Value: full cover.')
    expect(sentence(parameter, 'PART')).toBe('Value: Part.')
    expect(sentence(parameter, 'NONE')).toBe('Not complete yet.')
  })

  test('words a select option with its own parameters', () => {
    const { cover } = everyTypeTemplate().parameters
    const template = { parameters: { cover } }

    expect(
      textOf(
        [{ component: 'paragraph', text: '{{cover}}' }],
        template.parameters,
        { cover: 'CUSTOM', minCover: 40 }
      )
    ).toBe('at least 40% cover')
    expect(
      textOf(
        [{ component: 'paragraph', text: '{{cover}}' }],
        template.parameters,
        { cover: 'CUSTOM' }
      )
    ).toBe('Not complete yet.')
  })

  test('has no wording while a text value holds a placeholder, as GAS refuses one', () => {
    expect(
      textOf(
        [{ component: 'paragraph', text: '{{a}} {{b}}' }],
        {
          a: { type: 'text', label: 'A', required: true },
          b: { type: 'text', label: 'B' }
        },
        { a: '{{b}}', b: 'bee' }
      )
    ).toBe('Not complete yet.')
  })

  test('keeps a placeholder the template has no parameter for', () => {
    expect(textOf([{ component: 'paragraph', text: 'Hi {{unknown}}' }])).toBe(
      'Hi {{unknown}}'
    )
  })

  test('closes up the spaces an empty value leaves', () => {
    expect(
      textOf(
        [{ component: 'paragraph', text: 'Keep   {{note}}  records' }],
        { note: { type: 'text', label: 'Note' } },
        {}
      )
    ).toBe('Keep records')
  })

  test('separates blocks with a blank line', () => {
    expect(
      textOf([
        { component: 'heading', text: 'Records' },
        { component: 'paragraph', text: 'Keep them.' }
      ])
    ).toBe('Records\n\nKeep them.')
  })

  test('writes list items one a line', () => {
    expect(
      textOf([
        {
          component: 'unordered-list',
          items: [{ text: 'invoices' }, { text: 'photographs' }]
        },
        {
          component: 'ordered-list',
          items: [{ text: 'first' }, { text: 'second' }]
        }
      ])
    ).toBe('- invoices\n- photographs\n\n1. first\n2. second')
  })

  test('writes a link with its address', () => {
    expect(
      textOf([
        {
          component: 'paragraph',
          items: [
            { text: 'Read' },
            {
              component: 'url',
              text: 'the guidance',
              href: 'https://example.test'
            },
            { text: 'first.' }
          ]
        }
      ])
    ).toBe('Read the guidance (https://example.test) first.')
  })

  test('breaks a line at a line break and drops one standing alone', () => {
    expect(
      textOf([
        {
          component: 'paragraph',
          items: [{ text: 'one' }, { component: 'line-break' }, { text: 'two' }]
        },
        { component: 'line-break' }
      ])
    ).toBe('one\ntwo')
  })

  test('writes table rows with the cells divided', () => {
    expect(
      textOf([
        {
          component: 'table',
          head: [{ text: 'Item' }, { text: 'Count' }],
          rows: [[{ text: 'Posts' }, { text: '4' }], 'not a row']
        }
      ])
    ).toBe('Item | Count\nPosts | 4')
  })

  test('writes summary and description list rows as label and value', () => {
    expect(
      textOf([
        {
          component: 'summary-list',
          rows: [{ key: { text: 'Area' }, value: { text: '2 ha' } }]
        },
        {
          component: 'description-list',
          rows: [{ label: 'Length', value: '40 m' }]
        }
      ])
    ).toBe('Area: 2 ha\n\nLength: 40 m')
  })

  test('writes each accordion section heading then its content', () => {
    expect(
      textOf([
        {
          component: 'accordion',
          items: [
            {
              heading: { text: 'Before' },
              content: [{ component: 'paragraph', text: 'Plan it.' }]
            },
            { heading: 'After' }
          ]
        }
      ])
    ).toBe('Before\n\nPlan it.\n\nAfter')
  })

  test('writes nested components block by block', () => {
    expect(
      textOf([
        {
          component: 'details',
          title: 'More',
          summaryItems: [{ text: 'Open' }],
          components: [
            { component: 'paragraph', text: 'Inside.' },
            { component: 'warning-text', text: 'Careful.' }
          ]
        },
        {
          component: 'container',
          content: [{ text: 'plain' }, { text: 'run' }]
        }
      ])
    ).toBe('More\n\nOpen\n\nInside.\n\nCareful.\n\nplain run')
  })

  test('fills placeholders inside nested components', () => {
    expect(
      textOf(
        [
          {
            component: 'unordered-list',
            items: [{ text: 'at least {{n}} posts' }]
          }
        ],
        { n: { type: 'number', label: 'Posts', required: true } },
        { n: 4 }
      )
    ).toBe('- at least 4 posts')
  })
})

describe('multiselect wording, as GAS joins it', () => {
  const trees: RequirementParameter = {
    type: 'multiselect',
    label: 'Trees',
    options: [
      { value: 'oak', label: 'Oak', text: 'oak' },
      { value: 'ash', label: 'Ash', text: 'ash' },
      { value: 'elm', label: 'Elm', text: 'elm' }
    ]
  }

  // The cases of GAS's requirement-parameters.test.js, so the preview words a selection as GAS saves it.
  test.each([
    [{}, ['ash', 'oak'], 'oak and ash'],
    [{}, ['elm', 'ash', 'oak'], 'oak, ash and elm'],
    [{ separator: '/' }, ['oak', 'ash', 'elm'], 'oak/ash/elm'],
    [
      { separator: '; ', lastSeparator: ' and ' },
      ['oak', 'ash', 'elm'],
      'oak; ash and elm'
    ],
    [{ lastSeparator: ' or ' }, ['oak', 'ash', 'elm'], 'oak, ash or elm'],
    [{ lastSeparator: ' and ' }, ['oak'], 'oak']
  ])('with %j, %j reads "%s"', (separators, value, text) => {
    expect(sentence({ ...trees, ...separators }, value)).toBe(`Value: ${text}.`)
  })
})
