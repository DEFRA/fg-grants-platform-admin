import { getGrantTypesUseCase } from './get-grant-types.use-case.ts'

/**
 * The name to show for a grant on the page a failed save lands on. GAS may be
 * the thing that failed, so any trouble finding it falls back to the code.
 */
export const getGrantNameUseCase = async (code: string): Promise<string> => {
  try {
    const { grantTypes } = await getGrantTypesUseCase()

    return grantTypes.find((grant) => grant.code === code)?.name ?? code
  } catch {
    return code
  }
}
