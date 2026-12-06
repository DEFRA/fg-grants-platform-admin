import {
  isSameView,
  requirementsViews,
  toRememberedView,
  toRememberedViewHref,
  toViewPath,
  toViewSessionKey
} from './requirements-view.view-model.ts'

describe('requirements views', () => {
  test('gives each of the ten views its own path', () => {
    expect(requirementsViews.map(toViewPath)).toEqual([
      '',
      '/incomplete',
      '/tailored',
      '/added',
      '/removed',
      '/by-subject',
      '/by-subject/incomplete',
      '/by-subject/tailored',
      '/by-subject/added',
      '/by-subject/removed'
    ])
  })

  test('remembers one view per application', () => {
    expect(toViewSessionKey('grant', 'APP-1')).toBe(
      'requirementsView:grant/APP-1'
    )
  })

  test('reads the remembered view, or the default for anything else', () => {
    expect(toRememberedView({ grouping: 'subject', show: 'removed' })).toEqual({
      grouping: 'subject',
      show: 'removed'
    })
    expect(toRememberedView(undefined)).toEqual({
      grouping: 'category',
      show: 'all'
    })
    expect(toRememberedView({ grouping: 'subject', show: 'x' })).toEqual({
      grouping: 'category',
      show: 'all'
    })
    expect(
      toRememberedViewHref('/r', { grouping: 'subject', show: 'all' })
    ).toBe('/r/by-subject')
  })

  test('compares views', () => {
    expect(
      isSameView(
        { grouping: 'category', show: 'all' },
        { grouping: 'category', show: 'all' }
      )
    ).toBe(true)
    expect(
      isSameView(
        { grouping: 'category', show: 'all' },
        { grouping: 'subject', show: 'all' }
      )
    ).toBe(false)
  })
})
