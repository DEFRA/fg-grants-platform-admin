import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import {
  fromZonedInput,
  ukZone
} from '../../dev-ops/view-models/zoned-clock.ts'

const localValue = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const noon = 12
const hoursPerDay = 24
// Before this the UK kept local mean time, and years under 1000 have no date to read.
const earliestYear = 1970

const isRealLocalTime = ([
  year,
  month,
  day,
  hour,
  minute
]: number[]): boolean => {
  const calendar = new Date(Date.UTC(year, month - 1, day, hour, minute))

  return (
    calendar.getUTCFullYear() === year &&
    calendar.getUTCMonth() === month - 1 &&
    calendar.getUTCDate() === day &&
    calendar.getUTCHours() === hour &&
    calendar.getUTCMinutes() === minute
  )
}

/**
 * What a datetime-local input sends (no seconds), read as UK time and answered
 * as the UTC instant GAS takes. Undefined when it isn't a real date and time.
 * The hour the clocks repeat in October is read as its first pass, so the
 * answer does not depend on the server's own time zone.
 */
export const toUtcInstant = (value: string): string | undefined => {
  const parts = localValue.exec(value)

  if (!parts) {
    return undefined
  }

  const numbers = parts.slice(1).map(Number)

  if (
    numbers[0] < earliestYear ||
    numbers[3] >= hoursPerDay ||
    !isRealLocalTime(numbers)
  ) {
    return undefined
  }

  const instant = fromZonedInput(`${value}:00`, 'earliest', ukZone)

  if (Number.isNaN(instant.getTime())) {
    return undefined
  }

  return `${instant.toISOString().slice(0, 'YYYY-MM-DDTHH:mm'.length)}:00Z`
}

const toUkDate = (instant: string): TZDate | undefined =>
  utcInstant.test(instant)
    ? new TZDate(new Date(instant).getTime(), ukZone)
    : undefined

const toClock = (uk: TZDate): string => {
  const hour = uk.getHours()
  const minute = uk.getMinutes()

  if (minute === 0 && hour === noon) {
    return 'midday'
  }

  const hours = hour % noon || noon
  const minutes = minute === 0 ? '' : `:${String(minute).padStart(2, '0')}`

  return `${hours}${minutes}${hour < noon ? 'am' : 'pm'}`
}

/** A UTC instant as UK time in the page's words: "1 July 2027, 9am". */
export const formatUkDateTime = (instant: string, separator = ', '): string => {
  const uk = toUkDate(instant)

  return uk ? `${format(uk, 'd MMMM yyyy')}${separator}${toClock(uk)}` : instant
}

/** The same, for a sentence: "1 May 2027 at 12am". */
export const formatUkDateTimeInSentence = (instant: string): string =>
  formatUkDateTime(instant, ' at ')

/** A UTC instant as the value a datetime-local input shows, in UK time. */
export const toLocalInputValue = (instant: string): string => {
  const uk = toUkDate(instant)

  return uk ? format(uk, "yyyy-MM-dd'T'HH:mm") : ''
}
