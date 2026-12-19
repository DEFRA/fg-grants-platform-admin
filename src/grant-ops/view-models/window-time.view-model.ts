import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'

const ukTimeZone = 'Europe/London'
const localValue = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
const noon = 12

/**
 * What a datetime-local input sends (no seconds), read as UK time and answered
 * as the UTC instant GAS takes. Undefined when it isn't a real date and time.
 * A time inside a clock change is read as the date library reads it.
 */
export const toUtcInstant = (value: string): string | undefined => {
  const parts = localValue.exec(value)

  if (!parts) {
    return undefined
  }

  const [year, month, day, hour, minute] = parts.slice(1).map(Number)
  const uk = new TZDate(year, month - 1, day, hour, minute, 0, ukTimeZone)
  const isReal =
    uk.getFullYear() === year &&
    uk.getMonth() === month - 1 &&
    uk.getDate() === day &&
    uk.getMinutes() === minute &&
    hour < 24

  return isReal
    ? `${new Date(uk.getTime()).toISOString().slice(0, 'YYYY-MM-DDTHH:mm'.length)}:00Z`
    : undefined
}

const toUkDate = (instant: string): TZDate | undefined =>
  utcInstant.test(instant)
    ? new TZDate(new Date(instant).getTime(), ukTimeZone)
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
