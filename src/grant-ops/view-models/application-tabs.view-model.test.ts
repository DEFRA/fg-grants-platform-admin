import {
  toApplicationHref,
  toApplicationTabHref,
  toApplicationTabs
} from './application-tabs.view-model.ts'

describe('application tabs view model', () => {
  test('escapes the grant code and client reference in the application href', () => {
    expect(toApplicationHref('example grant', 'EGR/1')).toBe(
      '/grant-ops/grants/example%20grant/applications/EGR%2F1'
    )
  })

  test('points a tab at its page under the application', () => {
    expect(toApplicationTabHref('example-grant', 'EGR-1', 'requirements')).toBe(
      '/grant-ops/grants/example-grant/applications/EGR-1/requirements'
    )
  })

  test('shows claims and requirements between application data and payments', () => {
    expect(
      toApplicationTabs(
        'example-grant',
        'EGR-1',
        ['requirements', 'claims'],
        'requirements'
      )
    ).toEqual([
      { text: 'Application data', href: '#', current: false },
      {
        text: 'Claims',
        href: '/grant-ops/grants/example-grant/applications/EGR-1/claims',
        current: false
      },
      {
        text: 'Agreement requirements',
        href: '/grant-ops/grants/example-grant/applications/EGR-1/requirements',
        current: true
      },
      { text: 'Payments', href: '#', current: false }
    ])
  })

  test('leaves out a page the grant does not configure', () => {
    expect(
      toApplicationTabs('example-grant', 'EGR-1', ['claims'], 'claims').map(
        ({ text }) => text
      )
    ).toEqual(['Application data', 'Claims', 'Payments'])
  })

  test('ignores a tab id it does not know', () => {
    expect(
      toApplicationTabs('example-grant', 'EGR-1', ['payments'], 'claims').map(
        ({ text }) => text
      )
    ).toEqual(['Application data', 'Payments'])
  })
})
