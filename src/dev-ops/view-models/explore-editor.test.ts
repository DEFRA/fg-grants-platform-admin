import { qeCheck, qePaint, qeSuggest } from '../views/components/core/query.ts'
import type { QueryVocabulary } from '../views/components/core/query.ts'

/** Sources as GAS names them, `<namespace>.<name>`, in its order. */
const vocabulary: QueryVocabulary = {
  sources: [
    {
      name: 'gas.applications',
      detail: 'Applications',
      fields: [{ name: 'clientRef' }, { name: 'code' }]
    },
    { name: 'gas.grants', detail: 'Grant versions', fields: [] },
    {
      name: 'gas.events',
      detail: 'Events, in GAS',
      fields: [{ name: 'eventType' }]
    },
    {
      name: 'cw.cases',
      detail: 'Cases',
      fields: [{ name: 'caseRef' }, { name: 'workflowCode' }]
    },
    {
      name: 'cw.events',
      detail: 'Events, in Caseworking',
      fields: [{ name: 'eventType' }]
    }
  ],
  open: true
}

const sourceList =
  'db.gas.applications, gas.grants, gas.events, cw.cases or cw.events'

/** What the editor offers with the caret at the end of `text`. */
const offered = (text: string, vocab = vocabulary) =>
  qeSuggest(text, text.length, vocab).items.map(({ label, insert }) => ({
    label,
    insert
  }))

const labels = (text: string) => offered(text).map(({ label }) => label)

describe('the editor on a source named db.<namespace>.<name>', () => {
  test.each([
    'db.gas.applications.find()',
    'db.cw.cases.find({ caseRef: "x" }).sort({ caseRef: 1 }).limit(5)',
    'db.gas.events.aggregate([{ $group: { _id: "$eventType" } }])',
    'db . gas . applications . countDocuments()',
    'db.gas // GAS’s own\n  .applications.distinct("code")'
  ])('is quiet on %j', (text) => {
    expect(qeCheck(text, vocabulary)).toBeNull()
  })

  test.each([
    ['db.applications.find()', 3, 15],
    ['db.gas.cases.find()', 7, 12],
    ['db.gas.find()', 7, 11],
    ['db.gas..find()', 7, 8],
    ['db.gas', 6, 7],
    ['db.gas applications.find()', 7, 19]
  ])(
    'names every source at the word that names none in %j',
    (text, at, end) => {
      expect(qeCheck(text, vocabulary)).toEqual({
        message: sourceList,
        at,
        end
      })
    }
  )

  test('shows the first source in its example', () => {
    expect(qeCheck('find()', vocabulary)?.message).toBe(
      'Start with db. and what to look in: db.gas.applications.find({ … })'
    )
  })

  test('checks the method after the whole name', () => {
    expect(qeCheck('db.gas.applications.nope()', vocabulary)).toEqual({
      message:
        'A method goes here: find, aggregate, countDocuments or distinct',
      at: 20,
      end: 24
    })
  })

  test('checks what follows the method by the method after the whole name', () => {
    expect(
      qeCheck('db.cw.cases.aggregate([]).limit(1)', vocabulary)?.message
    ).toBe(
      'Nothing follows .aggregate(…): sort and limit with $sort and $limit stages'
    )
  })

  test('still takes one-word names from a vocabulary that has them', () => {
    const oneWord = {
      sources: [{ name: 'applications', fields: [] }],
      open: true
    }

    expect(qeCheck('db.applications.find().limit(1)', oneWord)).toBeNull()
    expect(labels('db.')).toContain('gas')
    expect(offered('db.', oneWord)).toEqual([
      { label: 'applications', insert: 'applications.' }
    ])
    expect(offered('db.applications.', oneWord)[0]).toEqual({
      label: 'find',
      insert: 'find({ '
    })
  })

  test('offers the namespaces after db., each with its sources', () => {
    expect(qeSuggest('db.', 3, vocabulary).items).toEqual([
      {
        insert: 'gas.',
        label: 'gas',
        detail: 'applications, grants or events',
        kind: 'source'
      },
      { insert: 'cw.', label: 'cw', detail: 'cases or events', kind: 'source' }
    ])
  })

  test('offers the namespaces that start with what is typed', () => {
    expect(labels('db.c')).toEqual(['cw'])
  })

  test('offers a namespace’s sources after db.<namespace>.', () => {
    expect(qeSuggest('db.gas.', 7, vocabulary).items).toEqual([
      {
        insert: 'applications.',
        label: 'applications',
        detail: 'Applications',
        kind: 'source'
      },
      {
        insert: 'grants.',
        label: 'grants',
        detail: 'Grant versions',
        kind: 'source'
      },
      {
        insert: 'events.',
        label: 'events',
        detail: 'Events, in GAS',
        kind: 'source'
      }
    ])
    expect(labels('db.gas.gr')).toEqual(['grants'])
  })

  test('offers a namespace’s sources, dot first, once the namespace is typed', () => {
    expect(offered('db.cw')).toEqual([
      { label: '.cases', insert: '.cases.' },
      { label: '.events', insert: '.events.' }
    ])
  })

  test('offers the methods after the whole name', () => {
    expect(labels('db.gas.applications.')).toEqual([
      'find',
      'aggregate',
      'countDocuments',
      'distinct'
    ])
    expect(labels('db.gas.applications')).toEqual([
      '.find',
      '.aggregate',
      '.countDocuments',
      '.distinct'
    ])
  })

  test('offers sort and limit after find', () => {
    expect(labels('db.cw.cases.find().')).toEqual(['sort', 'limit'])
    expect(labels('db.cw.cases.find()')).toEqual(['.'])
  })

  test('offers the named source’s fields', () => {
    expect(labels('db.cw.cases.find({ ')).toEqual(
      expect.arrayContaining(['caseRef', 'workflowCode'])
    )
    expect(labels('db.cw.cases.find({ ')).not.toContain('clientRef')
  })

  test('names the source when it asks for a field’s values', () => {
    expect(
      qeSuggest('db.gas.applications.find({ code: ', 33, vocabulary).values
    ).toEqual({
      source: 'gas.applications',
      field: 'code',
      q: '',
      inList: false
    })
  })

  test('colours each word of the name as a name, and the method as one', () => {
    const classes = qePaint('db.gas.applications.find()', vocabulary)
      .filter(({ cls }) => cls)
      .map(({ text, cls }) => [text, cls])

    expect(classes).toEqual([
      ['db', 'kw'],
      ['.', 'op'],
      ['gas', 'name'],
      ['.', 'op'],
      ['applications', 'name'],
      ['.', 'op'],
      ['find', 'fn'],
      ['(', 'op'],
      [')', 'op']
    ])
  })

  test('marks a field the named source doesn’t have', () => {
    expect(
      qePaint('db.cw.cases.find({ clientRef: 1 })', {
        ...vocabulary,
        open: false
      })
        .filter(({ cls }) => cls === 'unknown')
        .map(({ text }) => text)
    ).toEqual(['clientRef'])
  })
})
