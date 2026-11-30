// src/utils/orderSignals.ts
//
// Run 11 (owner rule 32): the orders LIST says, for each order, whether its
// Meta Purchase and OrderDelivered were sent or why not, and where its GA4
// purchase stands, so staff do not have to open every order. The words and
// rules are the Meta queue's own (utils/metaQueue.ts) and the consent check is
// the sender's own (utils/metaOrderConsent.ts), so the list can never say
// "Ready to send" for an event the sender would then skip. Read-only.

import 'server-only'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import { classifyMetaEvent, type QueueItem, type ConsentReason } from './metaQueue'
import { META_SIGNAL_COLUMNS, type MetaSignalOrder } from './metaSignals'
import { orderAdvertisingConsent } from './metaOrderConsent'
import type { ConversionAttempt } from './metaReply'

export interface OrderSignals {
  purchase: QueueItem
  delivered: QueueItem
  /** GA4 purchase (Google Phase 2B), in staff words. */
  ga4: { label: string; tone: 'good' | 'wait' | 'none' | 'bad' }
}

const GA4_LABEL: Record<string, OrderSignals['ga4']> = {
  transport_accepted: { label: 'GA4: sent', tone: 'good' },
  ambiguous: { label: 'GA4: sent, reply unclear', tone: 'wait' },
  claimed: { label: 'GA4: sending', tone: 'wait' },
  pending: { label: 'GA4: waiting', tone: 'wait' },
  held: { label: 'GA4: held (no consent receipt)', tone: 'bad' },
}

export function ga4Signal(status: string | null | undefined): OrderSignals['ga4'] {
  if (!status) return { label: 'GA4: not queued', tone: 'none' }
  return GA4_LABEL[status] ?? { label: `GA4: ${status.replace(/_/g, ' ')}`, tone: 'wait' }
}

type Row = MetaSignalOrder & {
  id: string
  visitor_id: string | null
  session_id: string | null
  arrival_id: string | null
  created_at: string | null
}

/** Never throws: an order whose facts cannot be read simply shows no chips. */
export async function loadOrderSignals(orderIds: string[]): Promise<Record<string, OrderSignals>> {
  if (!orderIds.length) return {}
  try {
    const db = createUntypedAdminClient()
    const [ordersRes, attemptsRes, ga4Res] = await Promise.all([
      db.from('orders').select(`id, visitor_id, session_id, arrival_id, created_at, ${META_SIGNAL_COLUMNS}`).in('id', orderIds),
      db.from('conversion_events').select('order_id,event_name,status,created_at,response_metadata').eq('platform', 'meta').in('order_id', orderIds),
      db.from('google_ga4_delivery').select('order_id,status').in('order_id', orderIds),
    ])
    if (ordersRes.error || !ordersRes.data) return {}
    const attempts = (attemptsRes.data ?? []) as ConversionAttempt[]
    const ga4 = new Map(((ga4Res.data ?? []) as { order_id: string; status: string }[]).map(r => [r.order_id, r.status]))
    const out: Record<string, OrderSignals> = {}
    await Promise.all((ordersRes.data as Row[]).map(async order => {
      const mine = attempts.filter(a => a.order_id === order.id)
      const purchaseAttempts = mine.filter(a => a.event_name === 'Purchase')
      const deliveredAttempts = mine.filter(a => a.event_name !== 'Purchase')
      // Consent is looked up only when an event is still unsent; a sent event
      // is labelled from its reply alone.
      const needsConsent = !order.purchase_event_sent_at || !order.delivered_event_sent_at
      const consent: ConsentReason | null = needsConsent
        ? (await orderAdvertisingConsent(order)).reason
        : null
      out[order.id] = {
        purchase: classifyMetaEvent(order, 'purchase', consent, purchaseAttempts),
        delivered: classifyMetaEvent(order, 'delivered', consent, deliveredAttempts),
        ga4: ga4Signal(ga4.get(order.id)),
      }
    }))
    return out
  } catch (err) {
    console.error('order signals read failed (list shows no signal chips):', err)
    return {}
  }
}
