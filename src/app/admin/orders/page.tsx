import type { Metadata } from 'next'
// src/app/admin/orders/page.tsx
//
// The orders list (admin upgrade D1-D6). This loads the counts, the search
// and the page of orders; OrdersList.tsx shows them, and each order opens on
// its own page (src/app/admin/orders/[id]/page.tsx).
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'
import { OPEN_STATUSES, applyFilter, chosenFilter } from './listQuery'
import OrdersList, { type ListOrder } from './OrdersList'
import { cleanSearch, isOrderCode } from '@/utils/orderSearch'
import { depositFigures } from '@/utils/orderDeposit'
import { loadOrderSignals } from '@/utils/orderSignals'

export const metadata: Metadata = { title: 'Orders' }
export const dynamic = 'force-dynamic'

const PER_PAGE = 20

const NEEDS_ATTENTION = OPEN_STATUSES
const OPEN = new Set(OPEN_STATUSES)

/** The newest matches a search shows; more than this and the search is too broad. */
const SEARCH_LIMIT = 200

type SearchParams = Promise<{ status?: string; filter?: string; page?: string; q?: string; ref?: string; new?: string; deleted?: string; error?: string }>

export default async function AdminOrdersPage(props: { searchParams: SearchParams }) {
  const sp = await props.searchParams
  // The form has its own page now; the links already in emails and Leads still open it.
  const reference = (sp.ref ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40)
  if (sp.new === '1' || reference) redirect(`/admin/orders/new${reference ? `?ref=${encodeURIComponent(reference)}` : ''}`)
  const supabase = await createClient()

  // Cleaned here, and again in the database (D3).
  const q = cleanSearch(sp.q)
  const status = chosenFilter(sp, Boolean(q))
  // Anything that isn't a positive integer falls back to page 1, rather than
  // reaching range() as NaN.
  const page = /^\d+$/.test(sp.page ?? '') ? Math.max(1, parseInt(sp.page!, 10)) : 1
  const from = (page - 1) * PER_PAGE

  // Lightweight overview for the tiles and filter counts. It intentionally
  // excludes customer details and line items.
  const { data: overviewRows } = await supabase
    .from('orders')
    .select('status, total_amount, preferred_delivery_date, is_test')
    .limit(5000)

  type OverviewRow = { status: string | null; total_amount: number | null; preferred_delivery_date: string | null; is_test: boolean | null }
  const overview = (overviewRows ?? []) as OverviewRow[]
  const statusOf = (row: OverviewRow) => row.status ?? 'pending_cod'
  // Test orders never count as work waiting, or as money to collect.
  const real = overview.filter(row => !row.is_test)
  // Every count is real orders only; test orders have their own tab (Run 4:
  // "All" used to read 145 while every other screen said 144 real orders).
  const counts: Record<string, number> = {
    attention: real.filter(row => NEEDS_ATTENTION.includes(statusOf(row))).length,
    all: real.length,
    test: overview.length - real.length,
  }
  for (const row of real) counts[statusOf(row)] = (counts[statusOf(row)] ?? 0) + 1
  counts.unscheduled = real.filter(row => statusOf(row) === 'confirmed' && !row.preferred_delivery_date).length
  counts.deposits = 0
  const tiles = {
    attention: counts.attention,
    toCollect: real.filter(row => OPEN.has(statusOf(row))).reduce((sum, row) => sum + Number(row.total_amount ?? 0), 0),
    confirmed: real.filter(row => statusOf(row) === 'confirmed').length,
    onHold: real.filter(row => statusOf(row) === 'on_hold').length,
    withPreferredDay: real.filter(row => OPEN.has(statusOf(row)) && row.preferred_delivery_date).length,
  }

  // Deposits already taken. A query of its own, and one that may come back
  // empty: the figure only exists once the deposit migration has run, and the
  // list must still open without it.
  const { data: depositRows } = await supabase
    .from('orders')
    .select('id, status, is_test, total_amount, deposit_paid')
    .gt('deposit_paid', 0)
    .limit(2000)
  const deposits: Record<string, number> = {}
  for (const row of (depositRows ?? []) as { id: string; status: string | null; is_test: boolean | null; total_amount: number | null; deposit_paid: number | null }[]) {
    const { deposit } = depositFigures(row.total_amount, row.deposit_paid)
    deposits[row.id] = deposit
    // Money already in the bank is not money still to collect.
    if (!row.is_test && OPEN.has(row.status ?? 'pending_cod')) { tiles.toCollect -= deposit; counts.deposits += 1 }
  }
  tiles.toCollect = Math.max(0, Math.round(tiles.toCollect * 100) / 100)

  // Search first, then the filter and the page on what it found.
  let matched: string[] | null = null
  let searchTooBroad: number | null = null
  if (q) {
    const { data: ids } = await supabase.rpc('search_orders', { p_query: q })
    const all = ids ?? []
    if (all.length > SEARCH_LIMIT) searchTooBroad = SEARCH_LIMIT
    matched = all.slice(0, SEARCH_LIMIT)
    // An order code or id that finds exactly one order opens it.
    if (isOrderCode(q) && matched.length === 1 && page === 1) redirect(`/admin/orders/${matched[0]}`)
  }

  let query = supabase
    .from('orders')
    .select(
      `id, status, source, channel, utm_source, manual_acquisition_source, gclid, gbraid, wbraid, fbclid, has_made_to_order, is_test, test_reason,
       customer_name, customer_phone, shipping_address, total_amount, created_at, preferred_delivery_date, delivered_at,
       special_instructions, wants_assembly, wants_sofa_removal, sofa_removal_seats, delivery_floor, delivery_has_lift,
       order_items (
         id, quantity, price_at_time_of_purchase, fabric_code, fabric_name, fabric_collection, customisation, custom_title,
         product_variants ( sku, color, products ( title ) )
       )`,
      { count: 'exact' },
    )

  query = applyFilter(query, status, matched)

  const { data: orders, error, count } = await query.order('created_at', { ascending: status === 'unscheduled' }).range(from, from + PER_PAGE - 1)

  // The admin's error screen says so and offers Try again; the reason stays in the server log.
  if (error) throw new Error(`Orders list: ${error.message}`)

  // Run 11: Meta Purchase / Delivered and GA4 status on each row of this page.
  const signals = await loadOrderSignals(((orders ?? []) as { id: string }[]).map(o => o.id))

  const total = count ?? 0
  return (
    <OrdersList
      orders={(orders ?? []) as ListOrder[]}
      signals={signals}
      total={total}
      overall={real.length}
      status={status}
      q={q}
      searchTooBroad={searchTooBroad}
      page={page}
      lastPage={Math.max(1, Math.ceil(total / PER_PAGE))}
      counts={counts}
      tiles={tiles}
      deposits={deposits}
      deleted={(sp.deleted ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase()}
      error={Boolean(sp.error)}
    />
  )
}
