import { getFromGas, putToGas } from '../../common/gas.ts'
import {
  changeGrantWindow,
  getGrantSettings
} from './grant-settings.repository.ts'

vi.mock(import('../../common/gas.ts'))

const window = {
  id: 'a1',
  name: 'Round 3',
  opensAt: '2027-07-01T08:00:00Z',
  closesAt: '2027-08-01T08:00:00Z',
  status: 'upcoming'
}

describe('getGrantSettings', () => {
  test('returns the settings with their windows', async () => {
    const body = {
      grantCode: 'woodland',
      open: true,
      revision: 2,
      windows: [window]
    }
    vi.mocked(getFromGas).mockResolvedValue(body)

    await expect(getGrantSettings('woodland')).resolves.toEqual(body)
  })

  test('reads settings from a GAS that does not return windows yet as having none', async () => {
    vi.mocked(getFromGas).mockResolvedValue({
      grantCode: 'woodland',
      open: true,
      revision: 2
    })

    await expect(getGrantSettings('woodland')).resolves.toEqual({
      grantCode: 'woodland',
      open: true,
      revision: 2,
      windows: []
    })
  })

  test.each([
    ['a window without a name', { windows: [{ ...window, name: undefined }] }],
    ['windows that are not a list', { windows: 'none' }],
    ['another grant', { grantCode: 'other' }]
  ])('answers a bad gateway for %s', async (_, change) => {
    vi.mocked(getFromGas).mockResolvedValue({
      grantCode: 'woodland',
      open: true,
      revision: 2,
      windows: [],
      ...change
    })

    await expect(getGrantSettings('woodland')).rejects.toMatchObject({
      output: { statusCode: 502 }
    })
  })
})

describe('changeGrantWindow', () => {
  const body = {
    grantCode: 'woodland',
    open: true,
    revision: 3,
    windows: [window]
  }
  const changes = {
    name: 'Round 3B',
    opensAt: '2027-07-01T09:00:00Z',
    closesAt: '2027-08-01T09:00:00Z'
  }

  test('puts the change with the revision and returns the settings', async () => {
    vi.mocked(putToGas).mockResolvedValue(body)

    await expect(
      changeGrantWindow('woodland', 'a1', changes, 2)
    ).resolves.toEqual(body)
    expect(putToGas).toHaveBeenCalledWith(
      '/grant-admin/grants/woodland/windows/a1',
      { payload: { ...changes, revision: 2 } }
    )
  })

  test('answers a bad gateway for settings of another grant', async () => {
    vi.mocked(putToGas).mockResolvedValue({ ...body, grantCode: 'other' })

    await expect(
      changeGrantWindow('woodland', 'a1', changes, 2)
    ).rejects.toMatchObject({ output: { statusCode: 502 } })
  })
})
