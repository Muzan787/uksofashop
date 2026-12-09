// src/utils/metaDispatch.ts
//
// Run 14: the automatic Meta sender (Admin -> Meta -> Automatic sending).
//
// It is not a second sender. It walks the same queue staff see, judged by the
// same rules (utils/metaQueue.ts classifyMetaEvent, with consent from
// utils/metaOrderConsent.ts), and for every item marked "Ready to send" it
// calls the same production sender the Send button calls
// (utils/orderConversions.ts reportOrderConversion). That sender claims the
// order's *_event_sent_at column with a conditional update before anything
// leaves, so the button and this job share one de-duplication point: whichever
// gets there first sends, the other finds the column claimed and does nothing.
//
// What it adds:
//   * oldest deadline first, a small cap per run, Purchase before Delivered;
//   * one bounded retry path for a send whose reply was unclear ("ambiguous":
//     timeout, network error, an unreadable reply). The retry reuses the SAME
//     event_id, which Meta de-duplicates for 48 hours, so a send that Meta did
//     accept but whose reply was lost cannot be counted twice. Retries stop at
//     MAX_ATTEMPTS, at 46 hours after the first dispatch (inside Meta's
//     de-duplication window), and at the 7-day event limit, whichever is first;
//   * a lease per order+event so two overlapping runs never retry the same one.
//
// It never changes an order's status, source, consent, hold or timestamps,
// never re-dates an event, never sends a test, held, cancelled, Google-origin
// or no-consent order, and does nothing at all unless the owner has switched
// it on. A rejected reply (Meta said no) is never retried automatically.
//
// Pure: everything that touches the database or Meta comes in through
// DispatchDeps, so scripts/meta-dispatch.test.cjs runs it against a fake.

import { classifyMetaEvent, type ConsentReason } from './metaQueue'
import type { MetaSignalOrder } from './metaSignals'
import type { ConversionAttempt } from './metaReply'

export type DispatchKind = 'purchase' | 'delivered'

export interface DispatchOrder extends MetaSignalOrder {
  id: string
}

export interface DispatchDeps {
  /** Owner switch, read at the start of every run. */
  enabled(): Promise<boolean>
  /** Orders confirmed or delivered inside Meta's 7-day window. */
  candidates(): Promise<DispatchOrder[]>
  /** Meta attempts already recorded for this order (conversion_events, platform meta). */
  attempts(orderId: string): Promise<ConversionAttempt[]>
  /** Re-checked at dispatch time, so a withdrawal since the last run wins. */
  consent(order: DispatchOrder): Promise<ConsentReason>
  /** Exclusive lease on one order+event; false when another run holds it. */
  lease(orderId: string, kind: DispatchKind, seconds: number): Promise<boolean>
  release(orderId: string, kind: DispatchKind): Promise<void>
  /** The production sender (claim-then-send). */
  send(orderId: string, kind: DispatchKind): Promise<void>
  /** The production sender, re-sending an ambiguous event with its original event_id. */
  resend(orderId: string, kind: DispatchKind): Promise<void>
  /** Fresh copy of the order after a send, to read the claimed column. */
  reload(orderId: string): Promise<DispatchOrder | null>
  now(): number
}

export const MAX_PER_RUN = 10
/** Run 18: no single run, manual or scheduled, may send more than this. */
export const MAX_PER_RUN_HARD = 25
export const MAX_ATTEMPTS = 3
/** Meta de-duplicates a repeated event_id for 48 hours; stay well inside it. */
export const RETRY_WINDOW_MS = 46 * 3600 * 1000
export const LEASE_SECONDS = 300
/** Run 16: a 'pending' receipt older than this had its reply lost: treat it as ambiguous. */
export const PENDING_STALE_MS = 10 * 60 * 1000
/** Run 16: wait at least this long after attempt n before attempt n+1. */
export const BACKOFF_MS = [10 * 60 * 1000, 60 * 60 * 1000] as const

/** The outcome an attempt stands for, with a stale pending receipt read as ambiguous. */
export function attemptOutcome(a: ConversionAttempt, now: number): string | undefined {
  const o = a.response_metadata?.outcome
  if (a.status === 'pending' || o === 'pending') {
    return now - Date.parse(a.created_at) > PENDING_STALE_MS ? 'ambiguous' : 'pending'
  }
  return o
}

const EVENT_NAME: Record<DispatchKind, string> = { purchase: 'Purchase', delivered: 'OrderDelivered' }

export interface DispatchSummary {
  enabled: boolean
  considered: number
  ready: number
  accepted: number
  ambiguous: number
  rejected: number
  skipped: number
  retried: number
  leaseBusy: number
  notSent: number
  /** Run 18: ready events not started this run (cap or time budget). They stay in the queue. */
  remaining: number
  /** Earliest send-by deadline still waiting after this run (ISO), for the Admin card. */
  nextDeadline: string | null
  /** Per-event lines with the order reference only - no customer data. */
  log: string[]
}

function eventAttempts(all: ConversionAttempt[], kind: DispatchKind) {
  return all
    .filter(a => a.event_name === EVENT_NAME[kind])
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/**
 * Whether an already-claimed event may be re-sent with its original event_id.
 * Only an unclear reply qualifies; Meta saying no, or Meta saying yes, never does.
 */
export function retryable(attempts: ConversionAttempt[], kind: DispatchKind, order: DispatchOrder, now: number): boolean {
  const mine = eventAttempts(attempts, kind)
  if (!mine.length || mine.length >= MAX_ATTEMPTS) return false
  const last = mine[mine.length - 1]
  if (attemptOutcome(last, now) !== 'ambiguous') return false
  if (mine.some(a => a.response_metadata?.outcome === 'accepted' || a.response_metadata?.outcome === 'rejected')) return false
  // Backoff: not again until the gap after this attempt number has passed.
  const gap = BACKOFF_MS[Math.min(mine.length, BACKOFF_MS.length) - 1]
  if (now - Date.parse(last.created_at) < gap) return false
  const first = Date.parse(mine[0].created_at)
  if (!Number.isFinite(first) || now - first > RETRY_WINDOW_MS) return false
  const eventAt = Date.parse((kind === 'purchase' ? order.confirmed_at : order.delivered_at) ?? '')
  if (!Number.isFinite(eventAt) || now - eventAt > 7 * 86400 * 1000) return false
  return true
}

const ref = (id: string) => id.substring(0, 8).toUpperCase()

/**
 * Run 18: how one run is bounded. The scheduled job uses the defaults. The
 * owner's manual "Send all eligible ..." buttons pass `only` (one event type
 * per press) and a time budget, so one press is one bounded batch; whatever is
 * left is reported as `remaining` and waits for the next press. Nothing is
 * ever queued for later.
 */
export interface RunOptions {
  only?: DispatchKind
  maxPerRun?: number
  /** Stop starting new sends once this many ms have passed since the run began. */
  budgetMs?: number
}

export async function runMetaDispatch(deps: DispatchDeps, opts: RunOptions = {}): Promise<DispatchSummary> {
  const s: DispatchSummary = {
    enabled: false, considered: 0, ready: 0, accepted: 0, ambiguous: 0, rejected: 0,
    skipped: 0, retried: 0, leaseBusy: 0, notSent: 0, remaining: 0, nextDeadline: null, log: [],
  }
  const cap = Math.max(1, Math.min(opts.maxPerRun ?? MAX_PER_RUN, MAX_PER_RUN_HARD))
  const kinds: DispatchKind[] = opts.only ? [opts.only] : ['purchase', 'delivered']
  const startedAt = deps.now()
  if (!(await deps.enabled())) return s
  s.enabled = true

  const orders = await deps.candidates()
  type Job = { order: DispatchOrder; kind: DispatchKind; sendBy: number; retry: boolean }
  const jobs: Job[] = []
  const waiting: number[] = []

  for (const order of orders) {
    const attempts = await deps.attempts(order.id)
    for (const kind of kinds) {
      s.considered++
      const now = deps.now()
      const sentAt = kind === 'purchase' ? order.purchase_event_sent_at : order.delivered_event_sent_at
      if (sentAt) {
        // Re-check every block a fresh send would face before any retry.
        if (!retryable(attempts, kind, order, now)) continue
        const consent = await deps.consent(order)
        const fresh = classifyMetaEvent({ ...order, purchase_event_sent_at: null, delivered_event_sent_at: null }, kind, consent, [], now)
        if (fresh.state !== 'eligible' || !fresh.sendBy) { s.log.push(`${ref(order.id)} ${kind}: retry blocked (${fresh.state})`); continue }
        jobs.push({ order, kind, sendBy: Date.parse(fresh.sendBy), retry: true })
        continue
      }
      // Cheap pre-check without consent first, so consent is only looked up
      // for events that could otherwise be sent.
      const pre = classifyMetaEvent(order, kind, 'recorded_grant', attempts, now)
      if (pre.state !== 'eligible') continue
      const consent = await deps.consent(order)
      const item = classifyMetaEvent(order, kind, consent, attempts, now)
      if (item.state !== 'eligible' || !item.sendBy) { s.log.push(`${ref(order.id)} ${kind}: ${item.state}`); continue }
      jobs.push({ order, kind, sendBy: Date.parse(item.sendBy), retry: false })
    }
  }

  // Oldest deadline first; for one order, Purchase before OrderDelivered.
  jobs.sort((a, b) => a.sendBy - b.sendBy || (a.order.id === b.order.id ? (a.kind === 'purchase' ? -1 : 1) : 0))
  s.ready = jobs.length

  let done = 0
  for (const job of jobs) {
    const overBudget = opts.budgetMs !== undefined && deps.now() - startedAt >= opts.budgetMs
    if (done >= cap || overBudget) { s.remaining++; waiting.push(job.sendBy); continue }
    const { order, kind } = job
    if (!(await deps.lease(order.id, kind, LEASE_SECONDS))) { s.leaseBusy++; waiting.push(job.sendBy); continue }
    try {
      done++
      if (job.retry) { await deps.resend(order.id, kind); s.retried++ }
      else await deps.send(order.id, kind)

      const after = await deps.reload(order.id)
      const claimed = after && (kind === 'purchase' ? after.purchase_event_sent_at : after.delivered_event_sent_at)
      const latest = eventAttempts(await deps.attempts(order.id), kind).pop()
      const outcome = latest?.response_metadata?.outcome ?? null
      if (!claimed && !job.retry) {
        // The sender declined (consent withdrawn a moment ago, hold placed,
        // tracking not live...). Nothing was sent; it stays in the queue.
        s.notSent++; waiting.push(job.sendBy)
        s.log.push(`${ref(order.id)} ${kind}: not sent${outcome === 'skipped' ? ` (${latest?.response_metadata?.reason ?? 'skipped'})` : ''}`)
        continue
      }
      if (outcome === 'accepted') s.accepted++
      else if (outcome === 'rejected') s.rejected++
      else if (outcome === 'skipped') s.skipped++
      else s.ambiguous++
      s.log.push(`${ref(order.id)} ${kind}: ${job.retry ? 'retried, ' : ''}${outcome ?? 'no reply recorded'}`)
    } finally {
      await deps.release(order.id, kind)
    }
  }
  if (waiting.length) s.nextDeadline = new Date(Math.min(...waiting)).toISOString()
  return s
}

/**
 * Run 16: PostgREST or() filter for the job's candidate query. An order stays
 * a candidate while Purchase is unsent, while it is delivered with
 * OrderDelivered unsent, or while either event was sent recently enough to
 * still be retried.
 */
export function metaCandidateFilter(retrySinceIso: string): string {
  return [
    'purchase_event_sent_at.is.null',
    'and(delivered_at.not.is.null,delivered_event_sent_at.is.null)',
    `purchase_event_sent_at.gte.${retrySinceIso}`,
    `delivered_event_sent_at.gte.${retrySinceIso}`,
  ].join(',')
}
