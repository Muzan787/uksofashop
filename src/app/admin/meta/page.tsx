import type { Metadata } from 'next'
import Link from 'next/link'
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
import { Chips, EmptyState, Finder, Metric, Metrics, Note, PageHeader, Pager, Pill, type Tone } from '@/components/Admin/ui/AdminUi'
import { StagePill } from '@/components/Admin/kit/OrderRows'
import { ga4Signal, type OrderSignals } from '@/utils/orderSignals'
import MetaHoldButtons from './MetaHoldButtons'
import MetaAutoSendCard from './MetaAutoSendCard'
import MetaBulkSend, { type BulkPreview } from './MetaBulkSend'
import { CancelledAfterSending, LatestEvents, ModeAndDevice, ReplyLine, SetupCard, type LoggedEvent } from './TrackingSections'

export const metadata: Metadata = { title: 'Conversions' }

type Stage = 'all' | 'purchase' | 'delivered'

/** Orders on one page. The counts and the send buttons always cover every order. */
const PER_PAGE = 20

/** The states staff can filter by. "Reply unclear" is shown too: those are the ones to look into. */
const STATES: QueueState[] = ['eligible', 'accepted', 'sent_unconfirmed', ...QUEUE_FILTERS.filter(s => s !== 'eligible' && s !== 'accepted')]

/** Links made before Run 28 used ?state=. They still open the same thing. */
const OLD_STATE: Record<string, QueueState> = { sent: 'accepted', pending: 'eligible', held: 'held' }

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

type SearchParams = Promise<{ stage?: string; state?: string; queue?: string; q?: string; page?: string }>

const QUEUE_TONE: Record<QueueState, Tone> = {
  eligible: 'ready',
  accepted: 'good',
  sent_unconfirmed: 'action',
  awaiting_evidence: 'action',
  consent_unavailable: 'quiet',
  too_old: 'quiet',
  held: 'quiet',
  google_origin: 'quiet',
  not_ready: 'quiet',
  blocked: 'bad',
}
const GA4_TONE: Record<OrderSignals['ga4']['tone'], Tone> = { good: 'good', wait: 'action', bad: 'bad', none: 'quiet' }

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
  const wanted = sp.queue ?? (stage !== 'all' ? OLD_STATE[sp.state ?? ''] : undefined)
  const queue: QueueState | null = STATES.includes(wanted as QueueState) ? wanted as QueueState : null
  const find = (sp.q ?? '').trim().slice(0, 80)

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

  const cancelledSent = orders.filter(cancelledAfterSending)
  const kinds: ('purchase' | 'delivered')[] = stage === 'all' ? ['purchase', 'delivered'] : [stage]
  const countOf = (kind: 'purchase' | 'delivered', ...states: QueueState[]) => orders.filter(o => states.includes(q(o)[kind].state)).length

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

  /** Orders with a chosen signal in this state, which is what the list below then shows. */
  const queueCount = (s: QueueState) => orders.filter(o => kinds.some(k => q(o)[k].state === s)).length

  // Eligible events rise to the top, soonest Meta deadline first, so nothing
  // expires unseen. Everything else is newest first.
  const deadline = (o: MetaOrder) => {
    const times = kinds.map(k => q(o)[k].sendBy).filter(Boolean).map(t => Date.parse(t as string))
    return times.length ? Math.min(...times) : Infinity
  }
  const needle = find.toLowerCase().replace(/^#/, '')
  const visible = orders
    .filter(o => queue ? kinds.some(k => q(o)[k].state === queue) : stage === 'all' || !['not_ready', 'blocked'].includes(q(o)[stage].state))
    .filter(o => !needle || o.id.toLowerCase().startsWith(needle) || (o.customer_name ?? '').toLowerCase().includes(needle))
    .sort((a, b) => {
      const [x, y] = [deadline(a), deadline(b)]
      return x === y ? Date.parse(b.created_at) - Date.parse(a.created_at) : x < y ? -1 : 1
    })
  const last = Math.max(1, Math.ceil(visible.length / PER_PAGE))
  const page = Math.min(last, Math.max(1, Math.trunc(Number(sp.page)) || 1))
  const shown = visible.slice((page - 1) * PER_PAGE, page * PER_PAGE)

  // Google's side of the same orders, so all three signals are read together.
  const ga4Res = shown.length
    ? await createUntypedAdminClient().from('google_ga4_delivery').select('order_id,status').in('order_id', shown.map(o => o.id))
    : { data: [], error: null }
  const ga4Of = new Map(((ga4Res.data ?? []) as { order_id: string; status: string }[]).map(r => [r.order_id, r.status]))

  const link = (change: Record<string, string | null>) => {
    const next = new URLSearchParams()
    for (const [k, v] of Object.entries({ stage: stage === 'all' ? null : stage, queue, q: find || null, ...change })) if (v) next.set(k, v)
    const text = next.toString()
    return text ? `/admin/meta?${text}` : '/admin/meta'
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Conversions"
        lead="What each real order can tell Meta and Google. A Purchase can go once the order is confirmed, a Delivery once it is really delivered. Both need the customer’s recorded advertising consent, and Meta only accepts them for 7 days."
      />

      <Metrics cols={5}>
        <Metric label="Meta Purchases ready" value={countOf('purchase', 'eligible')} note="orders" tone={countOf('purchase', 'eligible') ? 'ready' : 'plain'} href={link({ stage: 'purchase', queue: 'eligible', q: null })} />
        <Metric label="Meta Deliveries ready" value={countOf('delivered', 'eligible')} note="orders" tone={countOf('delivered', 'eligible') ? 'ready' : 'plain'} href={link({ stage: 'delivered', queue: 'eligible', q: null })} />
        <Metric label="Need a visit match" value={countOf('purchase', 'awaiting_evidence')} note="find the customer’s visit first" tone={countOf('purchase', 'awaiting_evidence') ? 'action' : 'plain'} href={link({ stage: 'purchase', queue: 'awaiting_evidence', q: null })} />
        <Metric label="Purchases accepted" value={countOf('purchase', 'accepted')} note="by Meta" tone="good" href={link({ stage: 'purchase', queue: 'accepted', q: null })} />
        <Metric label="Deliveries accepted" value={countOf('delivered', 'accepted')} note="by Meta" tone="good" href={link({ stage: 'delivered', queue: 'accepted', q: null })} />
      </Metrics>

      <MetaBulkSend purchase={bulkPreview('purchase')} delivered={bulkPreview('delivered')} />
      {attemptsFailed && (
        <Note tone="warn" role="alert">
          Meta’s replies could not be loaded just now, so sent events may show as “reply unclear”. That is a display gap, not proof Meta refused them.
        </Note>
      )}

      <section className="flex flex-col gap-3" aria-label="Every order">
        <Chips
          label="Signal"
          items={([['all', 'All signals'], ['purchase', 'Meta Purchase'], ['delivered', 'Meta Delivery']] as const).map(([key, text]) => ({
            href: link({ stage: key === 'all' ? null : key }), text, on: stage === key,
          }))}
        />
        <Chips
          label="State"
          items={[
            { href: link({ queue: null }), text: 'All orders', on: !queue },
            ...STATES.map(key => ({ href: link({ queue: key }), text: QUEUE_LABEL[key], count: queueCount(key), on: queue === key })),
          ]}
        />
        <Finder action="/admin/meta" q={find} label="Search by order code or name" placeholder="Order code or name" keep={{ stage: stage === 'all' ? undefined : stage, queue: queue ?? undefined }} />
        <p className="m-0 text-sm text-ink-500">{visible.length} {visible.length === 1 ? 'order' : 'orders'}</p>
      </section>

      {shown.length === 0 ? (
        <EmptyState title="No orders match" body="Try another signal or state, or clear the search." />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {shown.map(order => {
            const { purchase, delivered } = q(order)
            const ga4 = ga4Signal(ga4Of.get(order.id))
            const purchaseReply = replyFor(order.id, 'Purchase')
            const deliveredReply = replyFor(order.id, 'OrderDelivered')
            return (
              <li key={order.id} className="adm-signal-row">
                <div className="top">
                  <Link href={`/admin/orders/${order.id}`} className="font-mono text-[15px] font-bold text-ink-900 underline underline-offset-4">#{shortRef(order.id)}</Link>
                  <StagePill status={order.status} label={adminStatusLabel(order.status)} />
                  <span className="font-semibold text-ink-900">{order.customer_name}</span>
                  <span className="font-semibold tabular-nums text-ink-900">{money(order.total_amount)}</span>
                  {isQa(order) && <Pill>Test order</Pill>}
                  <span className="text-xs text-ink-500 sm:ml-auto" title={attributionTitle(order)}>
                    {sourceLabel(order.source)} · {isGoogleOnlyAcquisition(order) ? 'Google ad' : metaAttributedForAdmin(order) ? 'Meta ad' : 'no ad recorded'} · {dualTimeText(order.created_at)}
                  </span>
                </div>
                <div className="cells">
                  <div>
                    <h3>Meta Purchase</h3>
                    <Pill tone={QUEUE_TONE[purchase.state]}>{purchase.label}</Pill>
                    <p>{signalNote(order, 'purchase', purchase)}</p>
                    {purchaseReply && <ReplyLine reply={purchaseReply} />}
                    {purchase.state === 'eligible' && (
                      <MetaConversionButton orderId={order.id} kind="purchase" label="Send Purchase to Meta" className="adm-btn is-primary w-full" />
                    )}
                    {!order.purchase_event_sent_at && (unsentWaiting(order, 'purchase') || holdState(order) !== null) && (
                      <MetaHoldButtons orderId={order.id} state={holdState(order)} />
                    )}
                    {order.purchase_event_sent_at && order.status === 'cancelled' && (
                      <p className="!text-red-800">Sent before the order was cancelled. Don’t count it as revenue.</p>
                    )}
                  </div>
                  <div>
                    <h3>Meta Delivery</h3>
                    <Pill tone={QUEUE_TONE[delivered.state]}>{delivered.label}</Pill>
                    <p>{signalNote(order, 'delivered', delivered)}</p>
                    {deliveredReply && <ReplyLine reply={deliveredReply} />}
                    {delivered.state === 'eligible' && (
                      <>
                        <MetaConversionButton orderId={order.id} kind="delivered" label="Send Delivered to Meta" className="adm-btn is-primary w-full" />
                        {!order.purchase_event_sent_at && <p>The Purchase is still unsent, so this sends the Purchase first, then the Delivery.</p>}
                      </>
                    )}
                    {order.purchase_event_sent_at && !order.delivered_event_sent_at && deliveredEligible(order) && (
                      <MetaHoldButtons orderId={order.id} state={holdState(order)} />
                    )}
                  </div>
                  <div>
                    <h3>Google Analytics</h3>
                    {ga4Res.error
                      ? <p>Could not be read just now.</p>
                      : <Pill tone={GA4_TONE[ga4.tone]}>{ga4.label.replace(/^GA4: /, '').replace(/^./, c => c.toUpperCase())}</Pill>}
                    <p><Link href="/admin/google" className="underline underline-offset-4">Google conversions</Link> has the detail.</p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} last={last} href={n => link({ page: n > 1 ? String(n) : null })} />

      <MetaAutoSendCard />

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
