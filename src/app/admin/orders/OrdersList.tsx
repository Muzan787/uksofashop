// src/app/admin/orders/OrdersList.tsx
//
// The orders list (admin upgrade D1-D6; Run 28 design), given what page.tsx
// loaded: the figures, search, filters with counts, and one row per order: who,
// what they ordered, the delivery day and the money, so most orders need no
// opening. The row itself is the shared one (components/Admin/kit/OrderRows).
import Link from 'next/link'
import LegacyHashRedirect from './LegacyHashRedirect'
import { FILTERS } from './listQuery'
import { OrderTags, money, shortCode } from './OrderBits'
import SignalChips from '@/components/Admin/SignalChips'
import { Icon } from '@/components/Admin/kit/icons'
import { OrderRows, type OrderRow } from '@/components/Admin/kit/OrderRows'
import { Chips, EmptyState, Finder, Metric, Metrics, Note, PageHeader, Pager } from '@/components/Admin/kit/ui'
import type { OrderSignals } from '@/utils/orderSignals'
import type { AdminOrderItemDisplay } from '@/types/adminOrders'
import { formatUkMobile, whatsAppLink } from '@/utils/phone'
import { orderDeliveryDay } from '@/utils/orderDeliveryDay'
import { adminStatusLabel } from '@/utils/adminStatus'
import { dualTime } from '@/utils/adminTime'
import { itemTitle } from '@/utils/orderItemTitle'
import { describeFinish } from '@/utils/orderFinish'
import { describeCustomisation } from '@/utils/productOptions'
import { depositFigures } from '@/utils/orderDeposit'

export interface ListOrder {
  id: string
  status: string | null
  source: string | null
  utm_source: string | null
  manual_acquisition_source: string | null
  gclid: string | null
  gbraid: string | null
  wbraid: string | null
  fbclid: string | null
  channel: string | null
  has_made_to_order: boolean | null
  is_test: boolean | null
  test_reason: string | null
  customer_name: string
  customer_phone: string
  shipping_address: string
  total_amount: number
  created_at: string | null
  preferred_delivery_date: string | null
  delivered_at: string | null
  special_instructions: string | null
  wants_assembly: boolean | null
  wants_sofa_removal: boolean | null
  sofa_removal_seats: number | null
  delivery_floor: number | null
  delivery_has_lift: boolean | null
  order_items: AdminOrderItemDisplay[]
}

export interface OrdersListProps {
  orders: ListOrder[]
  /** Run 11: per-order Meta / GA4 signal status, keyed by order id. */
  signals?: Record<string, OrderSignals>
  /** Orders in this view (all pages), and in the whole shop. */
  total: number
  overall: number
  status: string
  q: string
  /** More matches than the list shows: the search needs narrowing. */
  searchTooBroad: number | null
  page: number
  lastPage: number
  counts: Record<string, number>
  tiles: { attention: number; toCollect: number; confirmed: number; onHold: number; withPreferredDay: number }
  /** Deposit already taken, in pounds, by order id. Only orders that have one. */
  deposits: Record<string, number>
  /** The code of an order just deleted, for the banner. */
  deleted: string
  error: boolean
}

/** One order as the shared row shows it. */
function toRow(order: ListOrder, taken: number): OrderRow {
  const { deposit, balance } = depositFigures(order.total_amount, taken)
  const floor = Number(order.delivery_floor ?? 0)
  const open = order.status !== 'delivered' && order.status !== 'cancelled'
  return {
    id: order.id,
    code: `#${shortCode(order.id)}`,
    status: order.status,
    statusLabel: adminStatusLabel(order.status),
    placed: dualTime(order.created_at),
    customer: order.customer_name,
    phone: { text: formatUkMobile(order.customer_phone), href: `tel:${order.customer_phone.replace(/\s+/g, '')}` },
    place: order.shipping_address,
    items: order.order_items.map((item, i) => {
      const finish = describeFinish({ ...item, color: item.product_variants?.color })
      return {
        key: item.id ?? String(i), quantity: item.quantity, title: itemTitle(item), finish: finish.label, code: finish.code, chosen: finish.chosen,
        details: describeCustomisation(item.customisation).map(line => `${line.label}: ${line.value}`).join(' · ') || null,
      }
    }),
    extras: [
      floor > 0 && `Upstairs: floor ${floor}, ${order.delivery_has_lift ? 'lift' : 'no lift'}`,
      order.wants_assembly && 'Assembly',
      order.wants_sofa_removal && `Take old sofa${order.sofa_removal_seats ? ` (${order.sofa_removal_seats} seats)` : ''}`,
    ].filter((x): x is string => Boolean(x)),
    note: order.special_instructions?.trim() || null,
    delivery: orderDeliveryDay(order),
    total: money(order.total_amount),
    deposit: deposit > 0 ? money(deposit) : null,
    balance: deposit > 0 && open ? money(balance) : null,
    whatsapp: whatsAppLink(order.customer_phone),
  }
}

export default function OrdersList({ orders, signals, total, overall, status, q, searchTooBroad, page, lastPage, counts, tiles, deposits, deleted, error }: OrdersListProps) {
  const query = (s: string, p = 1) => {
    const params = new URLSearchParams({ status: s })
    if (q) params.set('q', q)
    if (p > 1) params.set('page', String(p))
    return params.toString()
  }
  const href = (s: string, p = 1) => `/admin/orders?${query(s, p)}`
  const byId = new Map(orders.map(order => [order.id, order]))
  const filterName = FILTERS.find(f => f.key === status)?.label.toLowerCase()

  return (
    <div className="adm-stack">
      <LegacyHashRedirect />
      <PageHeader
        title="Orders"
        intro={`${overall} real ${overall === 1 ? 'order' : 'orders'} in all. Test orders have their own filter and are never counted.`}
        actions={<>
          <a href={`/admin/orders/export?${query(status)}`} className="adm-btn" download>Download CSV</a>
          <Link href="/admin/orders/new" className="adm-btn adm-only-phone" data-kind="primary"><Icon name="plus" size={17} /> WhatsApp or phone order</Link>
        </>}
      />

      {deleted && <Note tone="good" role="status">Order #{deleted} deleted.</Note>}
      {error && <Note tone="bad" role="alert">That didn’t work. Open the order and try again.</Note>}

      <Metrics label="Orders at a glance">
        <Metric label="Needs attention" value={tiles.attention} note="Waiting, confirmed or on hold" href={href('attention')} tone={tiles.attention ? 'action' : 'plain'} />
        <Metric label="To collect" value={money(tiles.toCollect)} note="On open orders, after deposits" href={href('deposits')} />
        <Metric label="Confirmed" value={tiles.confirmed} note={`${counts.unscheduled ?? 0} with no delivery day`} href={href('confirmed')} tone="ready" />
        <Metric label="On hold" value={tiles.onHold} note="Paused, to rebook" href={href('on_hold')} />
      </Metrics>

      <div className="flex min-w-0 flex-col gap-3">
        <Finder action="/admin/orders" q={q} label="Search orders" placeholder="Code, name, postcode or phone" keep={{ status: status !== 'attention' && status !== 'all' ? status : undefined }} id="order-search" />
        <Chips label="Filter orders" items={FILTERS.map(f => ({ href: href(f.key), text: f.label, count: counts[f.key] ?? 0, on: status === f.key }))} />
      </div>

      {q && (
        <p className="m-0 text-sm text-zinc-600">
          {total} {total === 1 ? 'order matches' : 'orders match'} “{q}”{status !== 'all' && ` in ${filterName}`}
          {searchTooBroad && ` (the newest ${searchTooBroad} shown; type more to narrow it)`}.{' '}
          <Link href={status !== 'attention' && status !== 'all' ? `/admin/orders?status=${status}` : '/admin/orders'} className="font-semibold text-zinc-900 underline">Clear search</Link>
        </p>
      )}
      {status === 'unscheduled' && <Note>Oldest first. Confirmed orders where the customer gave no day. That does not mean the delivery is late.</Note>}

      {orders.length > 0 ? (
        <OrderRows
          orders={orders.map(order => toRow(order, deposits[order.id] ?? 0))}
          foot={row => {
            const order = byId.get(row.id)!
            return <><OrderTags order={order} />{signals?.[order.id] && <SignalChips signals={signals[order.id]} />}</>
          }}
        />
      ) : (
        <EmptyState
          title={q ? 'No orders match that search' : status === 'attention' ? 'Nothing needs your attention' : 'No orders here'}
          body={q ? 'Try the order code, a surname, or the postcode.' : status === 'attention' ? 'Every order is delivered or cancelled.' : 'Try a different filter.'}
          action={q || status !== 'attention' ? <Link href="/admin/orders" className="adm-btn">Show what needs attention</Link> : undefined}
        />
      )}
      <Pager page={page} last={lastPage} href={p => href(status, p)} />
    </div>
  )
}
