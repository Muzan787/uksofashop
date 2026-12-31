// src/utils/unverifiedOrders.ts
//
// Confirmed orders nobody on staff has spoken to the customer about (Run 28):
// the customer pressed Confirm on their own link, and no verification has been
// recorded. One query for Home's count and the Workstation's lines, so the two
// always agree. Delivered and cancelled orders are past needing the call.
import 'server-only'
import { createUntypedAdminClient } from '@/utils/supabase/admin'

export interface UnverifiedOrder { id: string; confirmed_at: string | null; preferred_delivery_date: string | null }

/** Throws when it cannot be read, so a caller never mistakes that for "none". */
export async function loadUnverifiedOrders(): Promise<UnverifiedOrder[]> {
  const db = createUntypedAdminClient()
  const { data, error } = await db.from('orders')
    .select('id, confirmed_by, confirmed_at, preferred_delivery_date')
    .eq('is_test', false).eq('status', 'confirmed').order('confirmed_at', { ascending: true }).limit(500)
  if (error) throw error
  const open = ((data ?? []) as (UnverifiedOrder & { confirmed_by: string | null })[]).filter(o => o.confirmed_by !== 'staff')
  if (!open.length) return []
  const done = await db.from('order_verifications').select('order_id').in('order_id', open.map(o => o.id))
  if (done.error) throw done.error
  const verified = new Set(((done.data ?? []) as { order_id: string }[]).map(r => r.order_id))
  return open.filter(o => !verified.has(o.id))
}
