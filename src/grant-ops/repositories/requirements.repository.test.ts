import { getFromGas, postToGas, putToGas } from '../../common/gas.ts'
import {
  addChoicePage,
  bufferPage,
  requirementChangesPage,
  requirementDetail,
  requirementsOverview
} from '../test-fixtures.ts'
import {
  addRequirement,
  editRequirement,
  findRequirement,
  findRequirementChanges,
  findAddChoice,
  findAddTemplate,
  findRequirementsView,
  removeRequirement,
  restoreRequirement,
  readRequirementRefusal,
  splitRequirement
} from './requirements.repository.ts'

vi.mock(import('../../common/gas.ts'))

const application = { code: 'example-grant', clientRef: 'EGR-2026-00142' }
const requirement = { ...application, requirementId: 'requirement:2' }
const base =
  '/grant-admin/grants/example-grant/applications/EGR-2026-00142/requirements'
const written = {
  requirement: { id: 'requirement:2', title: 'Delivery', revision: 3 }
}

describe('requirements repository', () => {
  test.each([['full'], ['view-only']])(
    'keeps the %s access GAS granted',
    async (access) => {
      vi.mocked(getFromGas).mockResolvedValue({
        ...requirementsOverview(),
        access
      })

      await expect(findAddChoice(application)).resolves.toMatchObject({
        access
      })
    }
  )

  test.each([[undefined], ['admin']])(
    'refuses an answer whose access is %s as a broken contract',
    async (access) => {
      const { access: _access, ...answer } = requirementsOverview()
      vi.mocked(getFromGas).mockResolvedValue(
        access === undefined ? answer : { ...answer, access }
      )

      await expect(findAddChoice(application)).rejects.toMatchObject({
        output: { statusCode: 502 }
      })
      await expect(findRequirement(requirement)).rejects.toMatchObject({
        output: { statusCode: 502 }
      })
    }
  )

  test('reads a refused write’s fields and its page', () => {
    const page = requirementDetail({ access: 'view-only' })

    expect(
      readRequirementRefusal({
        fieldErrors: [
          { field: 'note', message: 'Note must be 500 characters or fewer' }
        ],
        page
      })
    ).toEqual({
      fieldErrors: [
        { field: 'note', message: 'Note must be 500 characters or fewer' }
      ],
      page
    })
  })

  test('refuses a refused write whose page has no access as a broken contract', () => {
    const { access: _access, ...page } = requirementDetail()

    expect(() => readRequirementRefusal({ page })).toThrow(
      expect.objectContaining({
        output: expect.objectContaining({ statusCode: 502 })
      })
    )
  })

  test('reads a refused write with only a page as refusing no field', () => {
    expect(readRequirementRefusal({ page: requirementDetail() })).toEqual({
      fieldErrors: [],
      page: requirementDetail()
    })
  })

  test('reads a refused write without a page as nothing to show again', () => {
    expect(readRequirementRefusal({ errorCode: 'X' })).toBeNull()
    expect(readRequirementRefusal(undefined)).toBeNull()
  })

  test('reads the add pages', async () => {
    vi.mocked(getFromGas).mockResolvedValueOnce(addChoicePage())
    vi.mocked(getFromGas).mockResolvedValueOnce(bufferPage())

    await expect(findAddChoice(application)).resolves.toEqual(addChoicePage())
    await expect(
      findAddTemplate({ ...application, templateCode: 'ACT1_BUFFER' })
    ).resolves.toEqual(bufferPage())
    expect(getFromGas).toHaveBeenNthCalledWith(1, `${base}/add`)
    expect(getFromGas).toHaveBeenNthCalledWith(2, `${base}/add/ACT1_BUFFER`)
  })

  test('reads one view of the overview', async () => {
    vi.mocked(getFromGas).mockResolvedValue(requirementsOverview())

    await expect(
      findRequirementsView(application, { grouping: 'subject', show: 'added' })
    ).resolves.toEqual(requirementsOverview())
    expect(getFromGas).toHaveBeenCalledWith(`${base}/views/subject/added`)
  })

  test('reads one page of the changes', async () => {
    vi.mocked(getFromGas).mockResolvedValue(requirementChangesPage())

    await expect(findRequirementChanges(application, 2)).resolves.toEqual(
      requirementChangesPage()
    )
    expect(getFromGas).toHaveBeenCalledWith(`${base}/changes/2`)
  })

  test('reads the wording and values saving a stale edit would give', () => {
    expect(
      readRequirementRefusal({
        page: requirementDetail(),
        mergedText: 'Merged.',
        mergedValues: { minimumUnits: 30 }
      })
    ).toEqual({
      fieldErrors: [],
      page: requirementDetail(),
      mergedText: 'Merged.',
      mergedValues: { minimumUnits: 30 }
    })
  })

  test('reads one requirement with its template', async () => {
    vi.mocked(getFromGas).mockResolvedValue(requirementDetail())

    await expect(findRequirement(requirement)).resolves.toEqual(
      requirementDetail()
    )
    expect(getFromGas).toHaveBeenCalledWith(`${base}/requirement%3A2`)
  })

  test('escapes path segments', async () => {
    vi.mocked(getFromGas).mockResolvedValue(requirementDetail())

    await findRequirement({
      code: 'example/../admin',
      clientRef: 'EGR 1',
      requirementId: 'a/b'
    })

    expect(getFromGas).toHaveBeenCalledWith(
      '/grant-admin/grants/example%2F..%2Fadmin/applications/EGR%201/requirements/a%2Fb'
    )
  })

  test('edits a requirement with its revision, values and note', async () => {
    vi.mocked(putToGas).mockResolvedValue(written)

    await expect(
      editRequirement({
        ...requirement,
        revision: 2,
        parameterValues: { minimumUnits: 40 },
        note: 'Agreed on site'
      })
    ).resolves.toEqual(written)
    expect(putToGas).toHaveBeenCalledWith(`${base}/requirement%3A2`, {
      payload: {
        revision: 2,
        parameterValues: { minimumUnits: 40 },
        note: 'Agreed on site'
      }
    })
  })

  test('sends no note when none was given', async () => {
    vi.mocked(putToGas).mockResolvedValue(written)

    await editRequirement({
      ...requirement,
      revision: 2,
      parameterValues: {},
      note: null
    })

    expect(putToGas).toHaveBeenCalledWith(`${base}/requirement%3A2`, {
      payload: { revision: 2, parameterValues: {} }
    })
  })

  test('adds a requirement from a template', async () => {
    vi.mocked(postToGas).mockResolvedValue(written)

    await addRequirement({
      ...application,
      templateCode: 'ACT1_BUFFER',
      subjectRefs: ['action:1'],
      parameterValues: { marginWidth: 6 },
      note: null
    })

    expect(postToGas).toHaveBeenCalledWith(base, {
      payload: {
        templateCode: 'ACT1_BUFFER',
        subjectRefs: ['action:1'],
        parameterValues: { marginWidth: 6 }
      }
    })
  })

  test('splits a requirement off with its own values', async () => {
    vi.mocked(postToGas).mockResolvedValue({
      sourceRequirement: written.requirement,
      splitRequirement: { id: 'requirement:5', title: 'Delivery', revision: 1 }
    })

    await splitRequirement({
      ...requirement,
      revision: 2,
      subjectRefs: ['action:3'],
      parameterValues: { minimumUnits: 10 },
      note: 'Smaller site'
    })

    expect(postToGas).toHaveBeenCalledWith(`${base}/requirement%3A2/split`, {
      payload: {
        revision: 2,
        subjectRefs: ['action:3'],
        parameterValues: { minimumUnits: 10 },
        note: 'Smaller site'
      }
    })
  })

  test('removes a requirement', async () => {
    await removeRequirement({
      ...requirement,
      revision: 2,
      subjectRefs: null,
      note: 'Not needed'
    })

    expect(postToGas).toHaveBeenCalledWith(`${base}/requirement%3A2/remove`, {
      payload: { revision: 2, note: 'Not needed' }
    })
  })

  test('removes a requirement from some of its subjects', async () => {
    await removeRequirement({
      ...requirement,
      revision: 2,
      subjectRefs: ['action:3'],
      note: null
    })

    expect(postToGas).toHaveBeenCalledWith(`${base}/requirement%3A2/remove`, {
      payload: { revision: 2, subjectRefs: ['action:3'] }
    })
  })

  test('restores a requirement', async () => {
    await restoreRequirement({ ...requirement, revision: 3, note: null })

    expect(postToGas).toHaveBeenCalledWith(`${base}/requirement%3A2/restore`, {
      payload: { revision: 3 }
    })
  })
})
