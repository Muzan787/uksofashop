// src/utils/googleSessionCapture.ts
//
// Run 16: consented, asynchronous GA4 session capture.
//
// The consent POST reads Google's _ga_<id> cookie once, but gtag usually
// writes that cookie a moment AFTER the visitor accepts, so the receipt was
// often saved with no session and the server-side purchase later went to GA4
// unattached to the visit. This asks the server to fill it later: twice after
// a grant (about 4 s and 10 s), again when checkout opens, and once more as
// an order backstop. It never runs without a grant, never sends an identifier
// itself (the server reads first-party cookies), and stops after the first
// success. It sends NO GA4 event, so it cannot duplicate a purchase.

export const SESSION_RETRY_MS = [4000, 10000] as const

export type CaptureReason = 'retry_4s' | 'retry_10s' | 'checkout' | 'order'

interface Deps {
  enabled: boolean
  consent: () => 'granted' | 'denied'
  /** Resolves true when the server holds a session for this receipt. */
  send: (reason: CaptureReason) => Promise<boolean>
  setTimer: (fn: () => void, ms: number) => unknown
  clearTimer: (handle: unknown) => void
}

export function createSessionCapture(deps: Deps) {
  let done = false
  let inflight: Promise<boolean> | null = null
  let timers: unknown[] = []

  const attempt = (reason: CaptureReason): Promise<boolean> => {
    if (!deps.enabled || done || deps.consent() !== 'granted') return Promise.resolve(done)
    if (inflight) return inflight
    inflight = deps.send(reason)
      .then(ok => { if (ok) { done = true; cancel() } return done })
      .catch(() => false)
      .finally(() => { inflight = null })
    return inflight
  }

  const cancel = () => { timers.forEach(t => deps.clearTimer(t)); timers = [] }

  /** After a grant. Calling it again (a second grant, a re-render) does not stack timers. */
  const schedule = () => {
    if (done || !deps.enabled) return
    cancel()
    timers = [
      deps.setTimer(() => { void attempt('retry_4s') }, SESSION_RETRY_MS[0]),
      deps.setTimer(() => { void attempt('retry_10s') }, SESSION_RETRY_MS[1]),
    ]
  }

  return { attempt, schedule, cancel, isDone: () => done, pending: () => timers.length }
}
