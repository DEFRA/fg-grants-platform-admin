/** A requirement has wording only once every required value is given and valid: until then the clause doesn't exist. */
export const incompleteWording = 'Not complete yet.'

const londonTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
})

const partsOf = (iso: string) =>
  Object.fromEntries(
    londonTime
      .formatToParts(new Date(iso))
      .map(({ type, value }) => [type, value])
  )

const dateOf = (parts: Record<string, string>) =>
  `${parts.day} ${parts.month} ${parts.year}`

const timeOf = (parts: Record<string, string>) =>
  `${parts.hour}:${parts.minute}${String(parts.dayPeriod).toLowerCase()}`

export const formatTimestamp = (iso: string): string => {
  const parts = partsOf(iso)

  return `${dateOf(parts)} at ${timeOf(parts)}`
}

export const formatTimeOnDate = (iso: string): string => {
  const parts = partsOf(iso)

  return `${timeOf(parts)} on ${dateOf(parts)}`
}

export const formatTime = (iso: string): string => timeOf(partsOf(iso))

export const capitalise = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1)

export const plural = (count: number, one: string, other: string): string =>
  count === 1 ? one : other
