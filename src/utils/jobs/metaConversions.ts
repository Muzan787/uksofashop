// src/utils/jobs/metaConversions.ts
//
// Run 14: the automatic Meta sender, started by pg_cron through
// /api/jobs/meta-conversions (same one-time-ticket route as the health check).
//
// This file only wires utils/metaDispatch.ts (pure, tested) to the real
// database and the real sender. It sends nothing unless ALL of these hold:
//   * shop_settings.meta_auto_send is true (owner switch, default false);
//   * the tracking mode chosen in Admin -> Meta is "live";
//   * this server is the production one (isServerTrackingEnabled).
// Every send goes through reportOrderConversion, the same function as the
// Send button, so consent, holds, test orders, Google-origin orders and the
// 7-day limit are judged exactly as they are for staff, and the order's
// *_event_sent_at claim is the one shared de-duplication point.

import 'server-only'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { reportOrderConversion } from '@/utils/orderConversions'
import { orderAdvertisingConsent } from '@/utils/metaOrderConsent'
import { getTrackingMode } from '@/utils/trackingMode'
import { isServerTrackingEnabled } from '@/utils/trackingEnv'
import { META_SIGNAL_COLUMNS } from '@/utils/metaSignals'
import { metaCandidateFilter, RETRY_WINDOW_MS, runMetaDispatch, type DispatchDeps, type DispatchOrder } from '@/utils/metaDispatch'
import type { ConversionAttempt } from '@/utils/metaReply'
import type { JobOutcome } from '@/utils/jobRuns'

const ORDER_COLUMNS = `id, created_at, visitor_id, session_id, arrival_id, ${META_SIGNAL_COLUMNS}`
const WINDOW_MS = 7 * 86400 * 1000

type Row = DispatchOrder & { created_at: string | null; visitor_id: string | null; session_id: string | null; arrival_id: string | null }

/**
 * Run 18: `manual` is the owner pressing "Send all eligible ..." in Admin ->
 * Meta. It needs the same production server and Live tracking mode as every
 * send, but NOT the automatic switch: a press is the owner's own decision, made
 * once, and it never schedules anything. The automatic job (`auto`) still sends
 * nothing unless shop_settings.meta_auto_send is true.
 */
export function metaDispatchDeps(mode: 'auto' | 'manual' = 'auto', who = 'job'): DispatchDeps {
  const db = createUntypedAdminClient()
  const holder = `${mode === 'manual' ? `manual-${who}` : 'job'}-${process.pid}-${Date.now()}`
  return {
    async enabled() {
      if (!isServerTrackingEnabled()) return false
      if ((await getTrackingMode()) !== 'live') return false
      if (mode === 'manual') return true
      const { data, error } = await db.from('shop_settings').select('meta_auto_send').maybeSingle()
      if (error) return false // column not there yet = switched off
      return (data as { meta_auto_send?: boolean } | null)?.meta_auto_send === true
    },
    async candidates() {
      const since = new Date(Date.now() - WINDOW_MS).toISOString()
      const { data, error } = await db.from('orders').select(ORDER_COLUMNS)
        .or(`confirmed_at.gte.${since},delivered_at.gte.${since}`)
        // Run 16: fully-sent orders out BEFORE the bounded selection, so a busy
        // week of already-sent orders can never push a waiting one past the
        // 200-row limit. Kept: anything with an event still unsent, and recent
        // sends still inside the ambiguous-retry window.
        .or(metaCandidateFilter(new Date(Date.now() - RETRY_WINDOW_MS).toISOString()))
        .order('confirmed_at', { ascending: true }).limit(200)
      if (error) throw new Error(`Could not read orders: ${error.message}`)
      return (data ?? []) as unknown as Row[]
    },
    async attempts(orderId) {
      const { data, error } = await db.from('conversion_events')
        .select('order_id, event_name, status, created_at, response_metadata')
        .eq('order_id', orderId).eq('platform', 'meta').order('created_at', { ascending: true })
      if (error) throw new Error(`Could not read attempts: ${error.message}`)
      return (data ?? []) as ConversionAttempt[]
    },
    async consent(order) {
      const o = order as Row
      return (await orderAdvertisingConsent({
        id: o.id, visitor_id: o.visitor_id, session_id: o.session_id, arrival_id: o.arrival_id, created_at: o.created_at,
      })).reason
    },
    async lease(orderId, kind, seconds) {
      const { data, error } = await db.rpc('claim_meta_dispatch_lease', { p_order_id: orderId, p_kind: kind, p_holder: holder, p_seconds: seconds })
      if (error) return false // no lease table = never send
      return data === true
    },
    async release(orderId, kind) {
      // Run 16 RPC frees only this holder's lease; the direct delete is the
      // fallback while only the Run 14 migration is applied. Either way an
      // unreleased lease expires on its own.
      const { error } = await db.rpc('release_meta_dispatch_lease', { p_order_id: orderId, p_kind: kind, p_holder: holder })
      if (error) await db.from('meta_dispatch_leases').delete().eq('order_id', orderId).eq('kind', kind).eq('holder', holder)
    },
    async send(orderId, kind) {
      // Same repair as the single Send Delivered button: a delivered sale never
      // gets OrderDelivered without its Purchase. The sender re-checks every
      // rule for the Purchase too, and its claim stops a second Purchase.
      if (kind === 'delivered') {
        const { data } = await db.from('orders').select('purchase_event_sent_at').eq('id', orderId).maybeSingle()
        if (data && !(data as { purchase_event_sent_at: string | null }).purchase_event_sent_at) {
          await reportOrderConversion(orderId, 'purchase')
        }
      }
      await reportOrderConversion(orderId, kind)
    },
    resend: (orderId, kind) => reportOrderConversion(orderId, kind, { retryAmbiguous: true }),
    async reload(orderId) {
      const { data } = await db.from('orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle()
      return (data ?? null) as unknown as Row | null
    },
    now: () => Date.now(),
  }
}

export async function runMetaConversions(): Promise<JobOutcome> {
  const s = await runMetaDispatch(metaDispatchDeps())
  if (!s.enabled) return { status: 'skipped', httpStatus: 200, body: { enabled: false } }
  const { log, ...counts } = s
  return { status: 'ok', httpStatus: 200, body: { ...counts, log: log.slice(0, 40) } }
}
