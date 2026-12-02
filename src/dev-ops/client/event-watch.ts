import { swapIn } from './event-swap.ts'
import type { Upgrade } from './event-swap.ts'

interface Check {
  settled: boolean
  failed: number
  allowed: number
}

/** After 2, 3, 5, 8 and 12 seconds: 30 in all, counting only time the tab is shown, waits for answers included. */
const dues = [2000, 5000, 10000, 18000, 30000]

const answerWithin = 4000

const isCheck = (body: unknown): body is Check => {
  const { settled, failed, allowed } = (body ?? {}) as Partial<Check>

  return (
    typeof settled === 'boolean' &&
    Number.isInteger(failed) &&
    Number.isInteger(allowed)
  )
}

/** Loaded once a result comes: importing it up front would run the components' setup before the banner is shown. */
const loadUpgrade = async (): Promise<Upgrade> =>
  (await import('../views/components/index.ts')).upgrade

const readOf = async <T>(
  href: string,
  signal: AbortSignal,
  read: (response: Response) => Promise<T>
): Promise<T | null> => {
  try {
    const response = await fetch(href, { cache: 'no-store', signal })

    return response.ok ? await read(response) : null
  } catch {
    return null
  }
}

const toResult = (html: string): Document | null => {
  const next = new DOMParser().parseFromString(html, 'text/html')

  return next.querySelector('#event-record[data-gpa-outcome] > .gpa-page')
    ? next
    : null
}

const fillIn = (alert: Element, { failed, allowed }: Check) => {
  for (const [selector, value] of [
    ['[data-gpa-failed]', failed],
    ['[data-gpa-allowed]', allowed]
  ] as const) {
    const slot = alert.querySelector(selector)
    if (slot) slot.textContent = String(value)
  }
}

/** The banner's content as one of the page's templates draws it, in place. */
const showFrom = (
  banner: HTMLElement,
  template: HTMLTemplateElement | null
) => {
  const alert =
    template && document.importNode(template.content, true).firstElementChild

  if (alert) {
    banner.className = alert.className
    banner.replaceChildren(...alert.childNodes)
  }
}

/** Nothing is swapped in or reloaded under an open dialog: that would throw away what is typed in it. */
const isDialogOpen = () => document.querySelector('dialog[open]') !== null

const watch = (banner: HTMLElement) => {
  const { statusHref, resultHref } = banner.dataset as {
    statusHref: string
    resultHref: string
  }
  const waiting = banner.cloneNode(true) as HTMLElement
  let next = 0
  let watching = true
  let last: Check | null = null
  let result: (() => void) | null = null
  let timer = 0
  let checking: 'due' | 'early' | null = null
  let away = false
  let inFlight: AbortController | null = null
  let shown = 0
  let shownFrom: number | null = null

  const isShown = () => !away && !document.hidden

  const elapsed = () =>
    shown + (shownFrom === null ? 0 : Date.now() - shownFrom)

  const setClock = (ms: number) => {
    shown = ms
    shownFrom = isShown() ? Date.now() : null
  }

  /** A banner taken off the page has nowhere to say how it went. */
  const isWatching = () => watching && banner.isConnected

  const ask = async <T>(href: string, read: (r: Response) => Promise<T>) => {
    const asked = new AbortController()
    inFlight = asked
    const giveUp = window.setTimeout(() => asked.abort(), answerWithin)
    const answer = await readOf(href, asked.signal, read)

    window.clearTimeout(giveUp)

    return asked.signal.aborted ? null : answer
  }

  /** Once the page is shown, with no dialog open: until then it is decided again. */
  const endWith = (run: () => void) => {
    if (!isShown() || isDialogOpen()) return

    watching = false
    run()
  }

  /** The page says where the event stands; its message is spent, so it doesn't watch again. */
  const reload = () => endWith(() => window.location.reload())

  const stopOn = (still: Check) => {
    watching = false
    const variant = still.failed > 0 ? 'retrying' : 'not-retried'
    showFrom(
      banner,
      document.querySelector(`template[data-gpa-watch-stopped="${variant}"]`)
    )
    fillIn(banner, still)
  }

  /** Only an event last known to be still on its way has anything to say. */
  const stop = () => (last && !last.settled ? stopOn(last) : reload())

  const settle = async () => {
    const html = await ask(resultHref, (response) => response.text())
    const next = html === null ? null : toResult(html)

    if (next === null) return

    const asked = inFlight
    const upgrade = await loadUpgrade().catch(() => null)
    if (asked?.signal.aborted) return
    if (!upgrade) return reload()

    result = () => {
      try {
        swapIn(next, banner, upgrade)
      } catch {
        window.location.reload()
      }
    }
  }

  const schedule = () => {
    window.clearTimeout(timer)
    if (!isWatching() || !isShown()) return
    if (result) return endWith(result)
    if (next === dues.length) return stop()

    timer = window.setTimeout(checkDue, Math.max(0, dues[next] - elapsed()))
  }

  const check = async (kind: 'due' | 'early') => {
    checking = kind
    const answer = await ask(statusHref, async (response) => {
      const body: unknown = await response.json()

      return isCheck(body) ? body : null
    })

    if (answer) last = answer
    if (answer?.settled) await settle()

    checking = null
    schedule()
  }

  const checkDue = () => {
    if (checking || !isWatching()) return

    next += 1
    check('due').catch(() => undefined)
  }

  /** A check brought forward spends no step: the ones left stay due when they were. */
  const checkNow = () => {
    window.clearTimeout(timer)
    if (checking || !isWatching()) return
    if (result) return endWith(result)
    if (next === dues.length) return stop()
    if (elapsed() >= dues[next]) return checkDue()

    check('early').catch(() => undefined)
  }

  banner.addEventListener('click', (event) => {
    if (!(event.target as Element).closest('[data-gpa-check-again]')) return

    event.preventDefault()
    banner.className = waiting.className
    banner.replaceChildren(...[...waiting.cloneNode(true).childNodes])
    banner.focus({ preventScroll: true })
    watching = true
    next = 0
    setClock(0)
    last = null
    schedule()
  })

  document.addEventListener('gpa-close', () => {
    if (!checking) schedule()
  })

  document.addEventListener('visibilitychange', () => {
    setClock(elapsed())
    if (document.hidden) {
      window.clearTimeout(timer)
    } else {
      checkNow()
    }
  })

  window.addEventListener('pagehide', () => {
    away = true
    // The event may have moved on by the time the page is back.
    result = null
    // The check this aborts stays due.
    if (checking === 'due') {
      checking = 'early'
      next -= 1
    }
    setClock(elapsed())
    window.clearTimeout(timer)
    inFlight?.abort()
  })

  window.addEventListener('pageshow', (event) => {
    away = false
    setClock(elapsed())
    if (event.persisted) checkNow()
  })

  banner.hidden = false
  setClock(0)
  schedule()
}

const banner = document.querySelector<HTMLElement>('[data-gpa-watch]')

if (banner) watch(banner)
