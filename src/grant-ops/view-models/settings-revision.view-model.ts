const wholeNumber = /^\d+$/

/**
 * The hidden field arrives as text; GAS takes a number. Anything that isn't
 * a whole number goes on unchanged so that GAS, not GrantOps, refuses it.
 */
export const toGasRevision = (field: string | undefined): unknown => {
  if (field === undefined || !wholeNumber.test(field)) {
    return field
  }

  const revision = Number(field)

  return Number.isSafeInteger(revision) ? revision : field
}
