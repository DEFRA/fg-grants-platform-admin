import {
  cleanWindowName,
  readWindowForm,
  toAddWindowPage,
  toGasWindowErrors
} from './window-form.view-model.ts'

const valid = {
  name: 'Round 3',
  opensAt: '2027-07-01T09:00',
  closesAt: '2027-08-01T09:00'
}

const textsOf = (values: typeof valid) => {
  const form = readWindowForm(values)

  return form.kind === 'invalid' ? form.errors.map((e) => e.text) : []
}

describe('cleanWindowName', () => {
  test('collapses and trims whitespace', () => {
    expect(cleanWindowName('  Round   3  ')).toBe('Round 3')
  })
})

describe('readWindowForm', () => {
  test('converts to UTC and cleans the name', () => {
    expect(readWindowForm({ ...valid, name: '  Round   3  ' })).toStrictEqual({
      kind: 'valid',
      window: {
        name: 'Round 3',
        opensAt: '2027-07-01T08:00:00Z',
        closesAt: '2027-08-01T08:00:00Z'
      }
    })
  })

  test('counts the name by characters, not code units', () => {
    expect(readWindowForm({ ...valid, name: '😀'.repeat(100) }).kind).toBe(
      'valid'
    )
    expect(textsOf({ ...valid, name: '😀'.repeat(101) })).toStrictEqual([
      'Window name must be 100 characters or less'
    ])
  })

  test.each([
    ['   ', 'Enter a window name'],
    ['x'.repeat(101), 'Window name must be 100 characters or less']
  ])('refuses the name %j', (name, message) => {
    expect(textsOf({ ...valid, name })).toStrictEqual([message])
  })

  test.each([
    ['opensAt', '', 'Enter the opening date and time'],
    ['opensAt', '2027-02-29T09:00', 'Opening date and time must be real'],
    ['opensAt', '2027-09-01T24:00', 'Opening date and time must be real'],
    ['opensAt', '01/09/27', 'Opening date and time must be real'],
    ['opensAt', '2027-09-01T09:00:30', 'Opening date and time must be real'],
    ['closesAt', '', 'Enter the closing date and time'],
    ['closesAt', '2027-02-29T09:00', 'Closing date and time must be real']
  ] as const)('refuses %s of %j', (field, value, message) => {
    const form = readWindowForm({ ...valid, [field]: value })
    expect(form).toMatchObject({
      kind: 'invalid',
      errors: [{ field, text: message, href: `#${field}` }]
    })
  })

  test('leaves every other rule to GAS', () => {
    expect(
      readWindowForm({ ...valid, closesAt: '2027-07-01T09:00' }).kind
    ).toBe('valid')
  })
})

describe('toGasWindowErrors', () => {
  test.each([
    ['name', 'NAME_REQUIRED', 'Enter a window name'],
    [
      'name',
      'NAME_INVALID_CHARACTERS',
      'Window name must only include letters, numbers, spaces and punctuation'
    ],
    [
      'closesAt',
      'CLOSES_AT_NOT_AFTER_OPENS_AT',
      'Closing date and time must be after the opening date and time'
    ]
  ])('maps %s %s', (field, code, text) => {
    expect(toGasWindowErrors({ details: { [field]: [code] } })).toStrictEqual([
      { field, text, href: `#${field}` }
    ])
  })

  const existing = {
    name: 'Round 2 applications',
    opensAt: '2027-02-01T09:00:00Z',
    closesAt: '2027-04-30T23:00:00Z'
  }

  test.each([
    [
      'OPENS_INSIDE',
      'opensAt',
      'Opening date and time must be 1 May 2027 at 12am or later, when Round 2 applications closes'
    ],
    [
      'CLOSES_INSIDE',
      'closesAt',
      'Closing date and time must be 1 February 2027 at 9am or earlier, when Round 2 applications opens'
    ],
    [
      'COVERS',
      undefined,
      'This window overlaps Round 2 applications (opens 1 February 2027, 9am, closes 1 May 2027, 12am)'
    ]
  ])('maps the %s overlap', (overlap, field, text) => {
    expect(
      toGasWindowErrors({ details: { overlaps: [{ ...existing, overlap }] } })
    ).toStrictEqual([{ field, text, href: field ? `#${field}` : '#opensAt' }])
  })

  test.each([
    undefined,
    null,
    {},
    { details: {} },
    { details: { name: ['UNKNOWN'] } },
    { details: { name: 'NAME_REQUIRED' } },
    { details: { overlaps: [{ overlap: 'OPENS_INSIDE' }, null, 'x'] } },
    { details: { overlaps: [{ ...existing, overlap: 'OTHER' }] } }
  ])('says nothing for %j', (body) => {
    expect(toGasWindowErrors(body)).toStrictEqual([])
  })
})

describe('toAddWindowPage', () => {
  const values = { name: '', opensAt: '', closesAt: '' }

  test('has no errors by default', () => {
    expect(
      toAddWindowPage('woodland', 'Woodland', { revision: 5, values })
    ).toMatchObject({
      pageTitle: 'Add a window',
      errorSummary: [],
      backHref: '/grant-ops/grants/woodland/admin',
      formAction: '/grant-ops/grants/woodland/admin/windows/new'
    })
  })

  test('shows the first message on each field and all of them in the summary', () => {
    const page = toAddWindowPage('woodland', 'Woodland', {
      revision: 5,
      values,
      errors: [
        { field: 'name', text: 'one', href: '#name' },
        { field: 'name', text: 'two', href: '#name' },
        { field: undefined, text: 'three', href: '#opensAt' }
      ]
    })
    expect(page.pageTitle).toBe('Error: Add a window')
    expect(page.errors).toStrictEqual({ name: 'one' })
    expect(page.errorSummary).toHaveLength(3)
  })

  test('explains a refusal as a whole', () => {
    const page = toAddWindowPage('woodland', 'Woodland', {
      revision: 5,
      values,
      notSaved: 'Nope'
    })
    expect(page.errorSummary).toStrictEqual([{ text: 'Nope' }])
    expect(page.pageTitle).toBe('Error: Add a window')
  })
})
