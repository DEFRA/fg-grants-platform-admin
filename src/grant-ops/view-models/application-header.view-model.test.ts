import { toHeader } from './application-header.view-model.ts'

describe('application header view model', () => {
  test('titles the header and lists the summary fields in the order given', () => {
    expect(
      toHeader({
        title: { text: 'Example Farm Partnership', type: 'string' },
        summary: {
          reference: { label: 'Reference', text: 'EGR-1', type: 'string' },
          sbi: { label: 'SBI', text: 900000101, type: 'number' }
        }
      })
    ).toEqual({
      title: 'Example Farm Partnership',
      summary: [
        { label: 'Reference', text: 'EGR-1' },
        { label: 'SBI', text: '900000101' }
      ]
    })
  })

  test('gives an empty header for an empty banner', () => {
    expect(toHeader({})).toEqual({ title: '', summary: [] })
  })

  test('keeps a field that has no label', () => {
    expect(
      toHeader({ summary: { note: { text: true, type: 'boolean' } } }).summary
    ).toEqual([{ label: undefined, text: 'true' }])
  })
})
