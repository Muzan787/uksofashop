// src/app/admin/find/route.ts
//
// The admin's one search box: orders by code, name, phone or postcode (the
// same search_orders function the list uses) and products by name or SKU.
import { NextResponse } from 'next/server'
import { isAdmin } from '@/utils/auth'
import { money, shortCode } from '@/app/admin/orders/OrderBits'
import { adminStatusLabel } from '@/utils/adminStatus'
import { cleanSearch } from '@/utils/orderSearch'
import { createClient } from '@/utils/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!await isAdmin()) return new NextResponse(null, { status: 403 })
  const q = cleanSearch(new URL(request.url).searchParams.get('q') ?? undefined)
  if (q.length < 2) return NextResponse.json({ orders: [], products: [] })
  const db = await createClient()
  const like = `%${q.replace(/[%_,()]/g, ' ').trim()}%`
  const [ids, byTitle, bySku] = await Promise.all([
    db.rpc('search_orders', { p_query: q }),
    db.from('products').select('id, title, base_price, is_active').ilike('title', like).order('title').limit(5),
    db.from('product_variants').select('sku, color, products!inner(id, title, base_price, is_active)').ilike('sku', like).limit(5),
  ])
  if (ids.error || byTitle.error || bySku.error) return NextResponse.json({ error: 'The search did not answer.' }, { status: 502 })
  const wanted = (ids.data ?? []).slice(0, 6)
  const found = wanted.length
    ? await db.from('orders').select('id, status, is_test, customer_name, total_amount').in('id', wanted).order('created_at', { ascending: false })
    : { data: [], error: null }
  if (found.error) return NextResponse.json({ error: 'The search did not answer.' }, { status: 502 })
  type Product = { id: string; title: string; base_price: number; is_active: boolean | null }
  const products = new Map<string, Product>()
  for (const v of (bySku.data ?? []) as unknown as { products: Product }[]) products.set(v.products.id, v.products)
  for (const p of (byTitle.data ?? []) as Product[]) products.set(p.id, p)
  return NextResponse.json({
    orders: (found.data ?? []).map(o => ({ href: `/admin/orders/${o.id}`, title: `#${shortCode(o.id)} · ${o.customer_name}`, note: `${adminStatusLabel(o.status)} · ${money(o.total_amount)}${o.is_test ? ' · Test' : ''}`, icon: 'orders' })),
    products: [...products.values()].slice(0, 5).map(p => ({ href: `/admin/inventory/${p.id}/edit`, title: p.title, note: `${money(p.base_price)}${p.is_active ? '' : ' · Hidden'}`, icon: 'products' })),
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
