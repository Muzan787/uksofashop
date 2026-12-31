// src/app/admin/orders/export/route.ts
//
// The orders on screen as a CSV: the same filter and search as the list, up to
// 2,000 of them, newest first. For the owner's own records, so it holds names,
// phones and addresses: admins only, never cached. A cell that starts like a
// formula is prefixed so a spreadsheet shows it as text.
import { sheetTime } from '@/utils/adminTime'
import { NextResponse } from 'next/server'
import { applyFilter, chosenFilter } from '../listQuery'
import { itemTitle } from '@/utils/orderItemTitle'
import { adminStatusLabel } from '@/utils/adminStatus'
import { isAdmin } from '@/utils/auth'
import { cleanSearch } from '@/utils/orderSearch'
import { createClient } from '@/utils/supabase/server'
import type { AdminOrderItemDisplay } from '@/types/adminOrders'

export const dynamic = 'force-dynamic'
const LIMIT = 2000
const cell = (v: unknown) => `"${String(v ?? '').replace(/^(?=[=+@\t\r-])/, "'").replace(/"/g, '""')}"`

export async function GET(request: Request) {
  if (!await isAdmin()) return new NextResponse(null, { status: 403 })
  const sp = Object.fromEntries(new URL(request.url).searchParams) as { status?: string; filter?: string; q?: string }
  const db = await createClient()
  const q = cleanSearch(sp.q)
  const status = chosenFilter(sp, Boolean(q))
  let matched: string[] | null = null
  if (q) {
    const { data, error } = await db.rpc('search_orders', { p_query: q })
    if (error) return NextResponse.json({ error: 'The search did not answer.' }, { status: 502 })
    matched = (data ?? []).slice(0, 200)
  }
  const query = applyFilter(db.from('orders').select(`id, status, source, channel, is_test, customer_name, customer_phone, customer_email, shipping_address, total_amount, deposit_paid,
    created_at, confirmed_at, preferred_delivery_date, delivered_at, order_items ( id, quantity, price_at_time_of_purchase, fabric_code, fabric_name, fabric_collection, customisation, custom_title, product_variants ( sku, color, products ( title ) ) )`), status, matched)
  const { data, error } = await query.order('created_at', { ascending: false }).limit(LIMIT)
  if (error) return NextResponse.json({ error: 'The orders could not be read.' }, { status: 502 })
  const head = ['Order', 'Status', 'Placed (UK)', 'Taken by', 'Customer', 'Phone', 'Email', 'Address', 'Items', 'Total', 'Deposit', 'To collect', 'Preferred day', 'Confirmed (UK)', 'Delivered (UK)', 'Test']
  const rows = (data ?? []).map(o => {
    const total = Number(o.total_amount ?? 0), deposit = Number(o.deposit_paid ?? 0)
    return [
      o.id.slice(0, 8).toUpperCase(), adminStatusLabel(o.status), sheetTime(o.created_at), o.channel ?? (o.source === 'whatsapp' ? 'whatsapp' : 'website'), o.customer_name, o.customer_phone, o.customer_email, o.shipping_address,
      ((o.order_items ?? []) as unknown as AdminOrderItemDisplay[]).map(i => `${i.quantity} x ${itemTitle(i)}`).join('; '), total.toFixed(2), deposit.toFixed(2),
      ['delivered', 'cancelled'].includes(o.status ?? '') ? '0.00' : Math.max(0, total - deposit).toFixed(2), o.preferred_delivery_date, sheetTime(o.confirmed_at), sheetTime(o.delivered_at), o.is_test ? 'Test' : '',
    ]
  })
  const csv = `\uFEFF${[head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')}`
  return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="orders-${status}-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'private, no-store' } })
}
