import { requireFullRequirementsAccessUseCase } from './require-full-requirements-access.use-case.ts'

describe('requireFullRequirementsAccessUseCase', () => {
  test('allows full access to an editable agreement', () => {
    expect(
      requireFullRequirementsAccessUseCase({ access: 'full', editable: true })
    ).toBeUndefined()
  })

  test('sends full access to a locked agreement back to the overview', () => {
    expect(
      requireFullRequirementsAccessUseCase({ access: 'full', editable: false })
    ).toEqual({ kind: 'locked' })
  })

  test.each([[true], [false]])(
    'forbids view-only access whether or not the agreement is editable (%s)',
    (editable) => {
      expect(() =>
        requireFullRequirementsAccessUseCase({
          access: 'view-only',
          editable
        })
      ).toThrow(
        expect.objectContaining({
          message: 'Insufficient scope',
          output: expect.objectContaining({ statusCode: 403 })
        })
      )
    }
  )
})
