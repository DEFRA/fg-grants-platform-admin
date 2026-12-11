import {
  addRequirementParams,
  applicationParams,
  requirementParams,
  requirementPayload
} from './requirement-route-input.view-model.ts'

describe('requirement route input', () => {
  test('takes the application params', () => {
    expect(
      applicationParams.validate({ code: 'example-grant', clientRef: 'EGR-1' })
        .error
    ).toBeUndefined()
  })

  test('requires a requirement id on a requirement route', () => {
    expect(
      requirementParams.validate({ code: 'example-grant', clientRef: 'EGR-1' })
        .error
    ).toBeDefined()
    expect(
      requirementParams.validate({
        code: 'example-grant',
        clientRef: 'EGR-1',
        requirementId: 'requirement:2'
      }).error
    ).toBeUndefined()
  })

  test('requires a template code on the add route', () => {
    expect(
      addRequirementParams.validate({
        code: 'example-grant',
        clientRef: 'EGR-1',
        templateCode: 'ACT1_BUFFER'
      }).error
    ).toBeUndefined()
    expect(
      addRequirementParams.validate({
        code: 'example-grant',
        clientRef: 'EGR-1'
      }).error
    ).toBeDefined()
  })

  test('takes text fields, empty ones and ticked lists', () => {
    expect(
      requirementPayload.validate({
        revision: '2',
        'p/text/siteNote': '',
        'p/multiselect/livestock': ['CATTLE', 'SHEEP']
      }).error
    ).toBeUndefined()
  })

  test.each([
    ['a value that is too long', { note: 'x'.repeat(10001) }],
    ['too many ticked values', { subjectRefs: Array(501).fill('action:1') }],
    ['a field name that is too long', { ['p/text/' + 'k'.repeat(500)]: 'x' }],
    ['an object value', { note: { nested: 'x' } }]
  ])('refuses %s', (_description, payload) => {
    expect(requirementPayload.validate(payload).error).toBeDefined()
  })
})
