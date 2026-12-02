import { statusCodes } from '../../common/status-codes.ts'
import type { HistoryEntryOf } from '../use-cases/event-state.ts'
import type {
  EventDetail,
  EventHistoryEntry
} from '../use-cases/get-event.use-case.ts'
import type { BannerText, Toast } from './event-banners.ts'
import { toEventQuery, toSelfHref } from './event-context.ts'
import type { EventContext } from './event-context.ts'
import { toEventHref } from './event-formats.ts'

/** What the page the redrive returned needs to check for its result, and to say how it went. */
export interface WatchModel {
  statusHref: string
  resultHref: string
  waiting: BannerText
  /** Without a script nothing checks, so it says how to find out. */
  noScript: BannerText & { reloadHref: string }
  stopped: {
    notRetried: BannerText
    /** Drawn around the counts the last check gave. */
    retrying: Omit<BannerText, 'text'> & { text: StoppedPart[] }
    againHref: string
  }
}

type StoppedPart = string | { count: 'failed' | 'allowed' }

const stillBanner = <T>(title: string, text: T) => ({
  tone: 'success' as const,
  title,
  text
})

const stoppedChecking = 'Stopped checking after 30 seconds.'

export const toWatch = (
  context: EventContext,
  waiting: BannerText
): WatchModel => {
  const href = toEventHref(context.key)
  const self = toSelfHref(context)

  return {
    statusHref: `${href}/status`,
    resultHref: `${href}/result${toEventQuery(context.from, context.tab)}`,
    waiting,
    noScript: {
      ...stillBanner(waiting.title, 'Reload the page to see how it went.'),
      reloadHref: self
    },
    stopped: {
      notRetried: stillBanner(
        waiting.title,
        `Not retried yet. ${stoppedChecking}`
      ),
      retrying: stillBanner<StoppedPart[]>(waiting.title, [
        'Still retrying: ',
        { count: 'failed' },
        ' of ',
        { count: 'allowed' },
        ` attempts have failed so far. ${stoppedChecking}`
      ]),
      againHref: self
    }
  }
}

type Attempt = HistoryEntryOf<'attempt'>

const isAttempt = (entry: EventHistoryEntry): entry is Attempt =>
  entry.kind === 'attempt'

const sameError = (a: Attempt, b: Attempt): boolean =>
  a.name === b.name && a.message === b.message

/** The newest error since the last redrive against the newest before it; null with either missing. */
const toSameError = ({ history }: EventDetail): boolean | null => {
  const redriven = history.findIndex(({ kind }) => kind === 'redriven')
  const since = history.slice(0, Math.max(redriven, 0)).find(isAttempt)
  const before = history.slice(redriven + 1).find(isAttempt)

  return redriven === -1 || !since || !before ? null : sameError(since, before)
}

const failedTexts = {
  same: 'It’s a dead letter again, with the same error.',
  different:
    'It’s a dead letter again, with a different error. History shows it.',
  unknown: 'It’s a dead letter again. History shows the error.'
}

const failedText = (same: boolean | null): string => {
  if (same === null) {
    return failedTexts.unknown
  }

  return same ? failedTexts.same : failedTexts.different
}

/** Failing again is a warning, not an error: the redrive worked, the event didn't. */
export const toFailedAgain = (event: EventDetail): BannerText => ({
  tone: 'warning',
  title: 'Failed again.',
  text: failedText(toSameError(event))
})

export const deliveredToast: Toast = {
  tone: 'success',
  text: 'Event delivered'
}

/** A check or a result that couldn't be read, or an event still on its way: the page asks again at its next check. */
export const noAnswerCode = statusCodes.badGateway
