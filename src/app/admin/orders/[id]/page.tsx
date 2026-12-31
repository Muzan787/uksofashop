import type { Metadata } from 'next'
// src/app/admin/orders/[id]/page.tsx
//
// One order, on its own page (admin upgrade E1-E13). This loads the order and
// everything around it; OrderView.tsx shows it.
import { notFound } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { loadOrder, loadPickers } from '../orderData'
import { shortCode } from '../OrderBits'
import { orderReviewLinks } from '@/utils/jobs/reviewRequests'
import OrderView, { type OrderFlowSend } from './OrderView'
import EvidenceTrail from './EvidenceTrail'
import { loadOrderSignals } from '@/utils/orderSignals'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>
type SearchParams = Promise<Record<string, string | undefined>>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function generateMetadata(props: { params: Params }): Promise<Metadata> {
  const { id } = await props.params
  return { title: UUID.test(id) ? `Order #${shortCode(id)}` : 'Order' }
}

export default async function AdminOrderPage(props: { params: Params; searchParams: SearchParams }) {
  const { id } = await props.params
  const sp = await props.searchParams
  if (!UUID.test(id)) notFound()

  const supabase = await createClient()
  const { data: order } = await loadOrder(supabase, id)
  if (!order) notFound()

  const [{ data: events }, { data: sends }, pickers, { data: { user } }, reviewLinks, { data: receiptLog }, { data: verified }, signals] = await Promise.all([
    supabase.from('order_events').select('id, created_at, kind, from_status, to_status, staff_id, note').eq('order_id', id).order('created_at', { ascending: true }),
    supabase.rpc('order_orderflow_sends', { p_order_id: id }),
    loadPickers(supabase),
    supabase.auth.getUser(),
    order.status === 'delivered' ? orderReviewLinks(order.id) : Promise.resolve([]),
    // When the receipt last went out, so a second press says so.
    supabase.from('email_log').select('created_at').eq('order_id', id).eq('kind', 'order-receipt').eq('status', 'sent').order('created_at', { ascending: false }).limit(1),
    supabase.from('order_verifications').select('verified_at, verified_by').eq('order_id', id).maybeSingle(),
    // The same answer the orders list and the Meta page give, with Meta's deadline.
    loadOrderSignals([id]),
  ])

  return (
    <OrderView
      order={order}
      events={events ?? []}
      sends={(sends ?? []) as unknown as OrderFlowSend[]}
      reviewLinks={reviewLinks}
      receiptSentAt={receiptLog?.[0]?.created_at ?? null}
      pickers={pickers}
      userId={user?.id ?? null}
      sp={sp}
      evidence={<EvidenceTrail order={order} />}
      verification={verified ?? null}
      signals={signals[id] ?? null}
    />
  )
}
