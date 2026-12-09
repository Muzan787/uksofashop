import type { Metadata } from 'next'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, Clock3, ShoppingCart, Truck } from 'lucide-react'
import { createClient } from '@/utils/supabase/server'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { requireAdmin } from '@/utils/auth'
import MetaConversionButton from '@/app/admin/orders/MetaConversionButton'
import { dualTimeText } from '@/utils/adminTime'
import { adminStatusLabel } from '@/utils/adminStatus'
import { cancelledAfterSending, deliveredEligible, holdState, isGoogleOnlyAcquisition, isQa, purchaseEligible } from '@/utils/metaSignals'
import { metaReply, type ConversionAttempt, type MetaReply } from '@/utils/metaReply'
import { classifyMetaEvent, META_EVENT_MAX_AGE_MS, QUEUE_FILTERS, QUEUE_LABEL, type ConsentReason, type QueueItem, type QueueState } from '@/utils/metaQueue'
import { orderAdvertisingConsent } from '@/utils/metaOrderConsent'
import { retryable } from '@/utils/metaDispatch'
import { trackingSetup } from '@/utils/trackingSetup'
import { TRACKING_MODES, type TrackingMode } from '@/utils/shopSettings'
import { PageHeader } from '@/components/Admin/ui/AdminUi'
import MetaHoldButtons from './MetaHoldButtons'
import MetaAutoSendCard from './MetaAutoSendCard'
import MetaBulkSend, { type BulkPreview } from './MetaBulkSend'
import { CancelledAfterSending, LatestEvents, ModeAndDevice, ReplyLine, SetupCard, type LoggedEvent } from './TrackingSections'

export const metadata: Metadata = { title: 'Meta' }

type Stage = 'all' | 'purchase' | 'delivered'
type SignalState = 'all' | 'sent' | 'pending' | 'held'

type MetaOrder = {
  id: string
  customer_name: string
  status: string | null
  total_amount: number | null
  created_at: string
  confirmed_at: string | null
  delivered_at: string | null
  cancelled_at: string | null
  purchase_event_sent_at: string | null
  delivered_event_sent_at: string | null
  utm_source: string | null
  gclid: string | null
  gbraid: string | null
  wbraid: string | null
  fbclid: string | null
  utm_campaign: string | null
  manual_acquisition_source: string | null
  manual_acquisition_note: string | null
  source: string | null
  cancellation_reason: string | null
  is_test: boolean | null
  visitor_id: string | null
  session_id: string | null
  arrival_id: string | null
  meta_signal_holds?: { state: string } | { state: string }[] | null
}

type SearchParams = Promise<{ stage?: string; state?: string; queue?: string }>

const QUEUE_TONE: Record<QueueState, string> = {
  eligible: 'border-amber-200 bg-amber-50 text-amber-700',
  accepted: 'border-green-200 bg-green-50 text-green-700',
  sent_unconfirmed: 'border-yellow-200 bg-yellow-50 text-yellow-800',
  awaiting_evidence: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  consent_unavailable: 'border-calico-300 bg-calico-100 text-ink-700',
  too_old: 'border-calico-300 bg-calico-50 text-ink-500',
  held: 'border-calico-300 bg-calico-100 text-ink-700',
  google_origin: 'border-sky-200 bg-sky-50 text-sky-700',
  not_ready: 'border-calico-300 bg-calico-50 text-ink-700',
  blocked: 'border-red-200 bg-red-50 text-red-700',
}

// Eligibility and "pending" live in utils/metaSignals.ts, shared with the
// More page's count, so the menu and this page always agree.

function metaAttributedForAdmin(order: MetaOrder): boolean {
  return (
    !isGoogleOnlyAcquisition(order) &&
    (['meta', 'fb', 'ig', 'facebook', 'instagram'].includes((order.utm_source || '').toLowerCase()) ||
      order.manual_acquisition_source === 'meta')
  )
}

function attributionTitle(order: MetaOrder): string {
  if (isGoogleOnlyAcquisition(order)) return 'Google acquisition evidence; a historical Meta send is not Meta attribution.'
  if (order.manual_acquisition_source === 'meta') {
    return order.manual_acquisition_note ?? 'Staff-confirmed Meta acquisition source'
  }
  if (order.utm_source === 'meta') return 'Tracked Meta acquisition source'
  if (order.purchase_event_sent_at || order.delivered_event_sent_at) {
    return 'A Meta conversion signal has been sent for this order; raw acquisition tracking may be missing.'
  }
  return 'No Meta attribution or Meta conversion signal is recorded.'
}

function sourceLabel(source: string | null): string {
  if (source === 'whatsapp') return 'WhatsApp'
  if (source === 'website') return 'Website'
  return source || 'Unknown'
}

function shortRef(id: string): string {
  return id.slice(0, 8).toUpperCase()
}

function money(value: number | null): string {
  return '£' + Number(value ?? 0).toFixed(2)
}

/** The moment the queue is judged at (server render time; kept out of the component body). */
function queueClock(): number {
  return Date.now()
}

/** The note under a signal: Meta's own time for a sent event, otherwise the queue's reason. */
function signalNote(order: MetaOrder, kind: 'purchase' | 'delivered', item: QueueItem): string {
  const sentAt = kind === 'purchase' ? order.purchase_event_sent_at : order.delivered_event_sent_at
  if (sentAt) {
    const when = dualTimeText(sentAt) ?? ''
    return isGoogleOnlyAcquisition(order) ? `Historical Meta dispatch ${when}; recorded acquisition is Google.` : `${when} · ${item.note}`
  }
  return item.sendBy ? `${item.note} Send by ${dualTimeText(item.sendBy)}.` : item.note
}

/**
 * Unsent, otherwise-sendable events need the recorded ad consent before the
 * queue can call them eligible. Looked up with the sender's own function.
 */
function needsConsent(order: MetaOrder, kind: 'purchase' | 'delivered', now: number): boolean {
  const sentAt = kind === 'purchase' ? order.purchase_event_sent_at : order.delivered_event_sent_at
  const eventAt = kind === 'purchase' ? order.confirmed_at : order.delivered_at
  const ready = kind === 'purchase' ? purchaseEligible(order) : deliveredEligible(order)
  return !sentAt && ready && !!eventAt && holdState(order) === null &&
    now - Date.parse(eventAt) <= META_EVENT_MAX_AGE_MS
}

export default async function MetaAdminPage(props: { searchParams: SearchParams }) {
  // The admin's own session has no SELECT grant on conversion_events (the
  // audit ledger is locked to the service role), so reading Meta's replies
  // with it returns nothing and every sent event looked like "reply unclear".
  // Read them server-side, after the admin check.
  await requireAdmin()
  const supabase = await createClient()
  const sp = await props.searchParams

  const stage: Stage =
    sp.stage === 'purchase' || sp.stage === 'delivered' ? sp.stage : 'all'
  const state: SignalState =
    stage !== 'all' && (sp.state === 'sent' || sp.state === 'pending' || sp.state === 'held') ? sp.state : 'all'
  const queue: QueueState | null = QUEUE_FILTERS.includes(sp.queue as QueueState) ? sp.queue as QueueState : null

  const [{ data, error }, attemptsRes, logRes, settingsRes] = await Promise.all([
    supabase
      .from('orders')
      .select(
        'id, customer_name, status, total_amount, created_at, confirmed_at, delivered_at, cancelled_at, purchase_event_sent_at, delivered_event_sent_at, utm_source, gclid, gbraid, wbraid, fbclid, utm_campaign, manual_acquisition_source, manual_acquisition_note, source, cancellation_reason, is_test, visitor_id, session_id, arrival_id, meta_signal_holds(state)',
      )
      .order('created_at', { ascending: false })
      .limit(5000),
    // Every Meta send attempt, for each order's reply and attempt count (N4).
    createUntypedAdminClient()
      .from('conversion_events')
      .select('order_id, event_name, status, created_at, response_metadata')
      .eq('platform', 'meta')
      .order('created_at', { ascending: false })
      .limit(5000),
    // The latest events as they were built (N7).
    supabase
      .from('tracking_event_log')
      .select('id, created_at, platform, event_name, mode, outcome, order_ref, payload')
      .order('created_at', { ascending: false })
      .limit(40),
    supabase.from('shop_settings').select('tracking_mode').maybeSingle(),
  ])
  const mode: TrackingMode = TRACKING_MODES.includes(settingsRes.data?.tracking_mode as TrackingMode)
    ? settingsRes.data?.tracking_mode as TrackingMode
    : 'live'
  const setup = trackingSetup()
  const latestEvents = (logRes.data ?? []) as LoggedEvent[]

  const attemptsFailed = Boolean(attemptsRes.error)
  const attemptsBy = new Map<string, ConversionAttempt[]>()
  for (const a of (attemptsRes.data ?? []) as ConversionAttempt[]) {
    if (!a.order_id) continue
    const key = `${a.order_id}:${a.event_name}`
    attemptsBy.set(key, [...(attemptsBy.get(key) ?? []), a])
  }
  const replyFor = (orderId: string, eventName: 'Purchase' | 'OrderDelivered'): MetaReply | null =>
    metaReply(attemptsBy.get(`${orderId}:${eventName}`) ?? [])

  if (error) {
    return (
      <div className="rounded-sm border border-red-200 bg-red-50 p-5 text-sm text-red-800">
        Could not load Meta conversion state: {error.message}
      </div>
    )
  }

  const orders = (data ?? []) as MetaOrder[]

  // Each order's Purchase and OrderDelivered, classified by the sender's own
  // rules (utils/metaQueue.ts). Consent is checked only where it decides the
  // answer, with the same function the sender calls.
  const now = queueClock()
  const consentFor = new Map<string, ConsentReason>()
  await Promise.all(
    orders
      .filter(o => needsConsent(o, 'purchase', now) || needsConsent(o, 'delivered', now))
      .map(async o => consentFor.set(o.id, (await orderAdvertisingConsent(o)).reason)),
  )
  const queueOf = new Map<string, { purchase: QueueItem; delivered: QueueItem }>()
  for (const o of orders) {
    const consent = consentFor.get(o.id) ?? null
    queueOf.set(o.id, {
      purchase: classifyMetaEvent(o, 'purchase', consent, attemptsBy.get(`${o.id}:Purchase`) ?? [], now),
      delivered: classifyMetaEvent(o, 'delivered', consent, attemptsBy.get(`${o.id}:OrderDelivered`) ?? [], now),
    })
  }
  const q = (o: MetaOrder) => queueOf.get(o.id)!
  const purchaseReady = (o: MetaOrder) => q(o).purchase.state === 'eligible'
  const deliveredReady = (o: MetaOrder) => q(o).delivered.state === 'eligible'
  const unsentWaiting = (o: MetaOrder, kind: 'purchase' | 'delivered') => {
    const s = q(o)[kind].state
    return s !== 'accepted' && s !== 'sent_unconfirmed' && s !== 'not_ready' && s !== 'blocked'
  }

  const purchaseSent = orders.filter(o => Boolean(o.purchase_event_sent_at))
  const purchasePendingRows = orders.filter(purchaseReady)
  const purchaseWaitingRows = orders.filter(o => unsentWaiting(o, 'purchase'))
  const deliveredSent = orders.filter(o => Boolean(o.delivered_event_sent_at))
  const deliveredPendingRows = orders.filter(deliveredReady)
  const deliveredWaitingRows = orders.filter(o => unsentWaiting(o, 'delivered'))
  const cancelledSent = orders.filter(cancelledAfterSending)

  // Run 18: the two "Send all eligible ..." buttons. Same classification as
  // the rows below; the server checks each event again when it is pressed.
  const bulkPreview = (kind: 'purchase' | 'delivered'): BulkPreview => {
    const ready = orders
      .filter(o => q(o)[kind].state === 'eligible' && q(o)[kind].sendBy)
      .sort((a, b) => Date.parse(q(a)[kind].sendBy!) - Date.parse(q(b)[kind].sendBy!))
    const reasons = new Map<string, number>()
    for (const o of orders) {
      const item = q(o)[kind]
      if (item.state === 'eligible' || !unsentWaiting(o, kind)) continue
      // Only events still inside Meta's window: older history is not a skip.
      if (item.state === 'too_old') continue
      reasons.set(item.label, (reasons.get(item.label) ?? 0) + 1)
    }
    // Sent events whose only reply was unclear and that the existing safe
    // policy (same event id, backoff, 3 tries, 46 h) would retry now.
    const retries = orders.filter(o => (kind === 'purchase' ? o.purchase_event_sent_at : o.delivered_event_sent_at) &&
      retryable(attemptsBy.get(`${o.id}:${kind === 'purchase' ? 'Purchase' : 'OrderDelivered'}`) ?? [], kind, o, now))
    return {
      kind,
      retryDue: retries.map(o => shortRef(o.id)),
      eligible: ready.map(o => ({ ref: shortRef(o.id), sendBy: dualTimeText(q(o)[kind].sendBy!) ?? '' })),
      skipped: [...reasons].map(([label, count]) => ({ label, count })),
      oldestDeadline: ready.length ? dualTimeText(q(ready[0])[kind].sendBy!) ?? null : null,
    }
  }

  const queueCount = (s: QueueState) =>
    orders.reduce((n, o) => n + (q(o).purchase.state === s ? 1 : 0) + (q(o).delivered.state === s ? 1 : 0), 0)

  let visible = orders.filter(order => {
    if (queue) return q(order).purchase.state === queue || q(order).delivered.state === queue

    if (stage === 'purchase') {
      if (state === 'sent') return Boolean(order.purchase_event_sent_at)
      if (state === 'pending') return purchaseReady(order)
      if (state === 'held') return holdState(order) !== null && !order.purchase_event_sent_at
      return purchaseEligible(order) || Boolean(order.purchase_event_sent_at)
    }

    if (stage === 'delivered') {
      if (state === 'sent') return Boolean(order.delivered_event_sent_at)
      if (state === 'pending') return deliveredReady(order)
      if (state === 'held') return holdState(order) !== null && !order.delivered_event_sent_at
      return deliveredEligible(order) || Boolean(order.delivered_event_sent_at)
    }

    return true
  })

  // In the all view, eligible events rise to the top, soonest Meta deadline
  // first, so nothing expires unseen. Inside a filter, newest-first.
  if (stage === 'all') {
    const deadline = (o: MetaOrder) => {
      const times = [q(o).purchase.sendBy, q(o).delivered.sendBy].filter(Boolean).map(t => Date.parse(t as string))
      return times.length ? Math.min(...times) : Infinity
    }
    visible = [...visible].sort((a, b) => {
      const diff = deadline(a) - deadline(b)
      if (diff !== 0 && Number.isFinite(Math.min(deadline(a), deadline(b)))) return diff
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }

  const stageHref = (nextStage: Stage) =>
    nextStage === 'all' ? '/admin/meta' : `/admin/meta?stage=${nextStage}`
  const stateHref = (nextState: SignalState) =>
    `/admin/meta?stage=${stage}&state=${nextState}`

  return (
    <div className="mx-auto max-w-6xl space-y-6 lg:space-y-8">
      <PageHeader
        title="Meta"
        lead="Order-linked Meta conversion control. Purchase becomes eligible only after the order is confirmed. Delivered becomes eligible only after the order is actually delivered."
      />
      <MetaBulkSend purchase={bulkPreview('purchase')} delivered={bulkPreview('delivered')} />
      <MetaAutoSendCard />
      {attemptsFailed && (
        <p role="alert" className="rounded-md border border-ember-500 bg-calico-100 p-4 text-sm text-ink-900">
          Meta&apos;s replies could not be loaded just now, so sent events may show as &ldquo;reply unclear&rdquo;. That is a display gap, not proof Meta refused them.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        <Link
          href="/admin/meta"
          className="rounded-md border border-calico-300 bg-white p-4 transition hover:border-calico-300"
        >
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-500">All orders</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{orders.length}</p>
          <p className="m-0 mt-1 text-xs text-ink-500">Full order-linked Meta view</p>
        </Link>

        <Link
          href="/admin/meta?stage=purchase&state=pending"
          className={`rounded-md border p-4 transition ${
            purchasePendingRows.length
              ? 'border-amber-300 bg-amber-50 hover:border-amber-400'
              : 'border-calico-300 bg-white hover:border-calico-300'
          }`}
        >
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">Purchase eligible to send</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{purchasePendingRows.length}</p>
          <p className="m-0 mt-1 text-xs text-ink-700">{purchaseWaitingRows.length} unsent in all · the rest have a reason below</p>
        </Link>

        <Link
          href="/admin/meta?stage=delivered&state=pending"
          className={`rounded-md border p-4 transition ${
            deliveredPendingRows.length
              ? 'border-amber-300 bg-amber-50 hover:border-amber-400'
              : 'border-calico-300 bg-white hover:border-calico-300'
          }`}
        >
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">Delivered eligible to send</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{deliveredPendingRows.length}</p>
          <p className="m-0 mt-1 text-xs text-ink-700">{deliveredWaitingRows.length} unsent in all · the rest have a reason below</p>
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-md border border-blue-200 bg-blue-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">Purchase signals</p>
              <p className="m-0 mt-1 text-sm font-semibold text-ink-900">
                {purchaseSent.length} sent · {purchasePendingRows.length} eligible
              </p>
            </div>
            <ShoppingCart className="h-5 w-5 text-blue-700" />
          </div>
        </div>
        <div className="rounded-md border border-green-200 bg-green-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-green-700">Delivered signals</p>
              <p className="m-0 mt-1 text-sm font-semibold text-ink-900">
                {deliveredSent.length} sent · {deliveredPendingRows.length} eligible
              </p>
            </div>
            <Truck className="h-5 w-5 text-green-700" />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {QUEUE_FILTERS.map(key => (
            <Link
              key={key}
              href={queue === key ? '/admin/meta' : `/admin/meta?queue=${key}`}
              className={`shrink-0 rounded-pill border px-3 py-1.5 text-[11px] font-bold transition ${
                queue === key ? 'border-ink-900 bg-ink-900 text-white' : QUEUE_TONE[key]
              }`}
            >
              {QUEUE_LABEL[key]} · {queueCount(key)}
            </Link>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
          {([
            ['all', 'All'],
            ['purchase', 'Purchase'],
            ['delivered', 'Delivered'],
          ] as const).map(([key, label]) => (
            <Link
              key={key}
              href={stageHref(key)}
              className={`shrink-0 rounded-sm px-4 py-2.5 text-xs font-bold transition ${
                stage === key
                  ? 'bg-ink-900 text-white'
                  : 'border border-calico-300 bg-white text-ink-700 hover:border-calico-300'
              }`}
            >
              {label}
            </Link>
          ))}
        </div>

        {stage !== 'all' && (
          <div className="flex gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
            {([
              ['all', 'All'],
              ['sent', 'Sent'],
              ['pending', 'Pending'],
              ['held', 'Held'],
            ] as const).map(([key, label]) => (
              <Link
                key={key}
                href={stateHref(key)}
                className={`shrink-0 rounded-pill px-3.5 py-2 text-xs font-bold transition ${
                  state === key
                    ? stage === 'purchase'
                      ? 'bg-blue-700 text-white'
                      : 'bg-green-700 text-white'
                    : 'border border-calico-300 bg-white text-ink-700 hover:border-calico-300'
                }`}
              >
                {label}
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        {visible.map(order => {
          const purchaseItem = q(order).purchase
          const deliveredItem = q(order).delivered
          const purchase = { label: purchaseItem.label, tone: QUEUE_TONE[purchaseItem.state], note: signalNote(order, 'purchase', purchaseItem) }
          const delivered = { label: deliveredItem.label, tone: QUEUE_TONE[deliveredItem.state], note: signalNote(order, 'delivered', deliveredItem) }
          const attributed = metaAttributedForAdmin(order)

          return (
            <div
              key={order.id}
              className={`rounded-md border bg-white p-4 shadow-sm sm:p-5 ${
                deliveredReady(order)
                  ? 'border-amber-300'
                  : purchaseReady(order)
                    ? 'border-blue-200'
                    : 'border-calico-300'
              }`}
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-ink-500">#{shortRef(order.id)}</span>
                    <span className="rounded-pill border border-calico-300 bg-calico-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-700">
                      {sourceLabel(order.source)}
                    </span>
                    {isGoogleOnlyAcquisition(order) && (
                      <span className="rounded-pill border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-sky-700">Google ad origin</span>
                    )}
                    {attributed && (
                      <span
                        title={attributionTitle(order)}
                        className="rounded-pill border border-blue-200 bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700"
                      >
                        Meta attributed
                      </span>
                    )}
                    {isQa(order) && (
                      <span className="rounded-pill border border-violet-200 bg-violet-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-violet-700">
                        QA / test
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="m-0 text-lg font-bold text-ink-900">{order.customer_name}</p>
                    <p className="m-0 text-lg font-bold text-ink-900">{money(order.total_amount)}</p>
                  </div>

                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-500">
                    <span className="font-semibold text-ink-700">
                      {adminStatusLabel(order.status)}
                    </span>
                    <span>{dualTimeText(order.created_at)}</span>
                  </div>
                </div>

                <Link
                  href={`/admin/orders/${order.id}`}
                  className="shrink-0 text-xs font-bold text-orange-600 hover:text-orange-700"
                >
                  Open in Orders →
                </Link>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-sm border border-calico-300 bg-calico-50 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="m-0 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-700">
                        <ShoppingCart className="h-4 w-4 text-blue-700" /> Purchase
                      </p>
                      <p className="m-0 mt-1 text-[11px] leading-relaxed text-ink-500">{purchase.note}</p>
                    </div>
                    <span className={`rounded-pill border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${purchase.tone}`}>
                      {purchase.label}
                    </span>
                  </div>

                  {purchaseReady(order) && (
                    <div className="mt-3">
                      <MetaConversionButton
                        orderId={order.id}
                        kind="purchase"
                        label="Send Purchase to Meta"
                        className="w-full rounded-sm bg-blue-700 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                    </div>
                  )}

                  {(() => { const r = replyFor(order.id, 'Purchase'); return r && <ReplyLine reply={r} /> })()}
                  {!order.purchase_event_sent_at && (unsentWaiting(order, 'purchase') || holdState(order) !== null) && (
                    <MetaHoldButtons orderId={order.id} state={holdState(order)} />
                  )}

                  {order.purchase_event_sent_at && order.status === 'cancelled' && (
                    <div className="mt-3 flex items-start gap-2 rounded-sm border border-red-200 bg-red-50 px-3 py-2 text-[11px] leading-relaxed text-red-800">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Purchase was sent before cancellation. Do not count it as current revenue.
                    </div>
                  )}
                </div>

                <div className="rounded-sm border border-calico-300 bg-calico-50 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="m-0 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-700">
                        <Truck className="h-4 w-4 text-green-700" /> Delivered
                      </p>
                      <p className="m-0 mt-1 text-[11px] leading-relaxed text-ink-500">{delivered.note}</p>
                    </div>
                    <span className={`rounded-pill border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${delivered.tone}`}>
                      {delivered.label}
                    </span>
                  </div>

                  {deliveredReady(order) && (
                    <div className="mt-3">
                      <MetaConversionButton
                        orderId={order.id}
                        kind="delivered"
                        label="Send Delivered to Meta"
                        className="w-full rounded-sm bg-green-700 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
                      />
                      {!order.purchase_event_sent_at && (
                        <p className="m-0 mt-1.5 text-[10px] leading-relaxed text-ink-500">
                          Purchase is still unsent. This action sends Purchase first, then OrderDelivered.
                        </p>
                      )}
                    </div>
                  )}
                  {(() => { const r = replyFor(order.id, 'OrderDelivered'); return r && <ReplyLine reply={r} /> })()}
                  {order.purchase_event_sent_at && !order.delivered_event_sent_at && deliveredEligible(order) && (
                    <MetaHoldButtons orderId={order.id} state={holdState(order)} />
                  )}
                </div>
              </div>
            </div>
          )
        })}

        {visible.length === 0 && (
          <div className="rounded-md border border-calico-300 bg-white py-12 text-center shadow-sm">
            <CheckCircle2 className="mx-auto h-10 w-10 text-green-500" />
            <p className="m-0 mt-3 text-lg font-bold text-ink-900">Nothing in this view</p>
            <p className="m-0 mt-1 text-sm text-ink-500">
              No orders match this filter. Other filters above may still have work.
            </p>
          </div>
        )}
      </div>

      <div className="rounded-md border border-calico-300 bg-calico-50 p-4 text-xs leading-relaxed text-ink-700">
        <p className="m-0 flex items-start gap-2">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
          <span>
            <strong className="text-ink-900">Ready to send means consent recorded and within Meta’s 7-day limit.</strong>{' '}Every other unsent event shows its reason: awaiting evidence (no linked visit), consent unavailable, too old, held or Google origin.{' '}
            A fresh COD submission is not a Purchase just because an order row exists. Purchase becomes actionable
            after confirmation; OrderDelivered becomes actionable after delivery. This keeps the Meta queue aligned
            with the real business funnel.
          </span>
        </p>
      </div>

      {/* Run 4: the tools staff rarely need - tracking mode, this device's
          exclusion, the setup check, the raw event log and the history of
          Purchases sent before an order was cancelled - live here, closed by
          default. They all still work exactly as before. */}
      <details className="rounded-lg border border-calico-300 bg-white p-4 shadow-sm">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between text-sm font-bold text-ink-900">
          Advanced and technical
          <span className="text-xs font-normal text-ink-500">tracking mode, this device, setup, raw events, cancelled after sending ({cancelledSent.length})</span>
        </summary>
        <div className="mt-4 space-y-4 border-t border-calico-300 pt-4">
          <ModeAndDevice mode={mode} liveServer={setup.find(item => item.key === 'live-server')?.state !== false} />
          <SetupCard setup={setup} />
          <LatestEvents events={latestEvents} />
          <CancelledAfterSending orders={cancelledSent} />
        </div>
      </details>
    </div>
  )
}
