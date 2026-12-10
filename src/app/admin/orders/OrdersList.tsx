// src/app/admin/orders/OrdersList.tsx
//
// The orders list (admin upgrade D1-D6), given what page.tsx loaded: the four
// tiles, search, filters with counts, and one row per order: who, what they
// ordered, the delivery day and the money, so most orders need no opening.
// The row opens the order's own page, where everything else lives.
import Link from 'next/link'
import { AlertTriangle, CalendarDays, CheckCircle2, Inbox, Search } from 'lucide-react'
import NewWhatsAppOrder, { type PickerFabric, type PickerVariant } from './NewWhatsAppOrder'
import LegacyHashRedirect from './LegacyHashRedirect'
import { OrderTags, StatusBadge, WhatsAppMark, money, shortCode } from './OrderBits'
import SignalChips from '@/components/Admin/SignalChips'
import type { OrderSignals } from '@/utils/orderSignals'
import type { AdminOrderItemDisplay } from '@/types/adminOrders'
import { formatUkMobile, whatsAppLink } from '@/utils/phone'
import { orderDeliveryDay, type DeliveryDay } from '@/utils/orderDeliveryDay'
import { dualTime } from '@/utils/adminTime'
import { firstName } from '@/utils/orderWhatsApp'
import { itemTitle } from '@/utils/orderItemTitle'
import { describeFinish } from '@/utils/orderFinish'
import { describeCustomisation } from '@/utils/productOptions'
import { depositFigures } from '@/utils/orderDeposit'

export const FILTERS = [
  { key: 'attention', label: 'Needs attention' },
  { key: 'all', label: 'All' },
  { key: 'pending_cod', label: 'Waiting' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'on_hold', label: 'On hold' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'test', label: 'Test' },
] as const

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
  pickers: { variants: PickerVariant[]; fabrics: PickerFabric[] }
  /** A WhatsApp reference to open the new-order form with (?ref=). */
  reference: string
  /** Open the new-order form straight away (?new=1, from Home). */
  openForm: boolean
  /** The code of an order just deleted, for the banner. */
  deleted: string
  error: boolean
}

export default function OrdersList({
  orders, signals, total, overall, status, q, searchTooBroad, page, lastPage, counts, tiles, deposits, pickers, reference, openForm, deleted, error,
}: OrdersListProps) {
  const href = (s: string, p = 1) => {
    const params = new URLSearchParams()
    params.set('status', s)
    if (q) params.set('q', q)
    if (p > 1) params.set('page', String(p))
    return `/admin/orders?${params.toString()}`
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-500 lg:space-y-6">
      <LegacyHashRedirect />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="m-0 text-2xl font-bold tracking-tight text-ink-900 lg:text-3xl">Orders</h1>
        <span className="text-sm text-ink-500">{overall} real orders in all · {total} in this view</span>
      </div>

      {/* D6: after a delete. */}
      {deleted && (
        <div role="status" className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> Order #{deleted} deleted.
        </div>
      )}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> That didn&apos;t work. Open the order and try again.
        </div>
      )}

      <NewWhatsAppOrder variants={pickers.variants} fabrics={pickers.fabrics} initialReference={reference} initialOpen={openForm} />

      {/* D2: at-a-glance workload. Operational counts, not ad reporting; test orders are left out. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link href={href('attention')} className="min-w-0 rounded-md border border-amber-200 bg-amber-50 p-3.5 transition hover:border-amber-300 lg:p-4">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">Needs attention</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{tiles.attention}</p>
          <p className="m-0 mt-1 text-xs text-ink-700">Waiting, confirmed or on hold</p>
        </Link>
        <Link href={href('attention')} className="min-w-0 rounded-md border border-calico-300 bg-white p-3.5 transition hover:border-calico-300 lg:p-4">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-ink-500">To collect</p>
          <p className="m-0 mt-2 break-words text-xl font-bold tabular-nums text-ink-900 lg:text-2xl">{money(tiles.toCollect)}</p>
          <p className="m-0 mt-1 text-xs text-ink-500">On orders not yet delivered</p>
        </Link>
        <Link href={href('confirmed')} className="min-w-0 rounded-md border border-amber-200 bg-amber-50 p-3.5 transition hover:border-amber-300 lg:p-4">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-700">Confirmed</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{tiles.confirmed}</p>
          <p className="m-0 mt-1 text-xs text-ink-700">
            {tiles.withPreferredDay} open {tiles.withPreferredDay === 1 ? 'order has' : 'orders have'} a preferred day
          </p>
        </Link>
        <Link href={href('on_hold')} className="min-w-0 rounded-md border border-orange-200 bg-orange-50 p-3.5 transition hover:border-orange-300 lg:p-4">
          <p className="m-0 text-[10px] font-bold uppercase tracking-[0.18em] text-orange-700">On hold</p>
          <p className="m-0 mt-2 text-2xl font-bold text-ink-900">{tiles.onHold}</p>
          <p className="m-0 mt-1 text-xs text-ink-700">Paused; to rebook</p>
        </Link>
      </div>

      {/* D3: search. The same cleaning happens again in the database. */}
      <form action="/admin/orders" method="get" role="search" className="flex gap-2">
        {status !== 'attention' && status !== 'all' && <input type="hidden" name="status" value={status} />}
        <label htmlFor="order-search" className="sr-only">Search orders</label>
        <input
          id="order-search"
          name="q"
          type="search"
          defaultValue={q}
          maxLength={80}
          autoComplete="off"
          placeholder="Code, name, postcode or phone"
          className="min-h-11 min-w-0 flex-1 rounded-sm border border-calico-300 bg-white px-3 py-2.5 text-base text-ink-900 focus:border-ink-900 focus:outline-none"
        />
        <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-sm bg-ink-900 px-4 text-sm font-bold text-white hover:bg-ink-700">
          <Search className="h-4 w-4" aria-hidden="true" /> Search
        </button>
      </form>
      {q && (
        <p className="m-0 -mt-2 flex flex-wrap items-center gap-x-3 text-sm text-ink-700">
          <span>
            {total} {total === 1 ? 'order matches' : 'orders match'} &ldquo;{q}&rdquo;
            {searchTooBroad && ` (the newest ${searchTooBroad} shown; type more to narrow it)`}
          </span>
          <Link href={status !== 'attention' && status !== 'all' ? `/admin/orders?status=${status}` : '/admin/orders'} className="inline-flex min-h-11 items-center font-semibold text-ink-900 underline">
            Clear search
          </Link>
        </p>
      )}

      {/* D1: filters with counts. On phones they scroll sideways. */}
      <nav aria-label="Filter orders" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [&::-webkit-scrollbar]:hidden lg:mx-0 lg:px-0">
        {FILTERS.map(f => (
          <Link
            key={f.key}
            href={href(f.key)}
            aria-current={status === f.key ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-sm px-3.5 text-xs font-bold transition ${
              status === f.key ? 'bg-ink-900 text-white' : 'border border-calico-300 bg-white text-ink-700 hover:border-calico-300'
            }`}
          >
            {f.label}
            <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${status === f.key ? 'bg-white/15 text-white' : 'bg-calico-100 text-ink-500'}`}>
              {counts[f.key] ?? 0}
            </span>
          </Link>
        ))}
      </nav>

      {/* D5: one row per order. The rows lay themselves out by the width they
          are given: columns when there is room, stacked on a phone. */}
      {orders.length > 0 && (
        <div className="@container">
          <div className="overflow-hidden rounded-md border border-calico-300 bg-white shadow-sm">
            <div aria-hidden="true" className={`hidden border-b border-calico-300 bg-calico-100 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-500 @4xl:grid ${COLUMNS}`}>
              <span>Order</span>
              <span>Customer</span>
              <span>What they ordered</span>
              <span>Delivery date</span>
              <span className="text-right">Price</span>
              <span />
            </div>
            <ul className="m-0 list-none divide-y divide-calico-300 p-0">
              {orders.map(order => (
                <OrderRow key={order.id} order={order} deposit={deposits[order.id] ?? 0}>
                  {signals?.[order.id] && <SignalChips signals={signals[order.id]} />}
                </OrderRow>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* D6: the empty state. */}
      {orders.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-calico-300 bg-white px-4 py-12 text-center shadow-sm">
          <Inbox className="mb-3 h-12 w-12 text-calico-300" aria-hidden="true" />
          <p className="m-0 text-lg font-bold text-ink-900">
            {q ? 'No orders match that search' : status === 'attention' ? 'Nothing needs your attention' : 'No orders here'}
          </p>
          <p className="m-0 mt-1 text-sm text-ink-500">
            {q ? 'Try the order code, a surname, or the postcode.' : status === 'attention' ? 'Every order is either on its way or done.' : 'Try a different filter.'}
          </p>
        </div>
      )}

      {/* D4: 20 a page, Newer and Older. */}
      {lastPage > 1 && (
        <div className="flex items-center justify-between gap-4 pt-1">
          {page > 1 ? (
            <Link href={href(status, page - 1)} className="inline-flex min-h-11 items-center rounded-sm border border-calico-300 bg-white px-4 text-xs font-bold text-ink-700 transition hover:border-calico-300">
              ← Newer
            </Link>
          ) : <span />}
          <span className="text-xs font-medium text-ink-500">Page {page} of {lastPage}</span>
          {page < lastPage ? (
            <Link href={href(status, page + 1)} className="inline-flex min-h-11 items-center rounded-sm border border-calico-300 bg-white px-4 text-xs font-bold text-ink-700 transition hover:border-calico-300">
              Older →
            </Link>
          ) : <span />}
        </div>
      )}
    </div>
  )
}

/** The row's columns once there is room for them; the heading strip shares it. */
const COLUMNS = '@4xl:grid-cols-[9rem_minmax(0,10rem)_minmax(0,1fr)_8rem_6.5rem_2.75rem] @4xl:gap-x-3'

const DAY_TONE: Record<DeliveryDay['tone'], string> = {
  late: 'text-red-700',
  soon: 'text-amber-800',
  set: 'text-ink-900',
  done: 'text-green-800',
  none: 'text-ink-500',
}

/**
 * One order. The order code is the link and its hit area is stretched over
 * the whole row; the phone number and WhatsApp sit above it.
 */
function OrderRow({ order, deposit, children }: { order: ListOrder; deposit: number; children?: React.ReactNode }) {
  const placed = dualTime(order.created_at)
  const chat = whatsAppLink(order.customer_phone)
  const delivery = orderDeliveryDay(order)
  const { balance } = depositFigures(order.total_amount, deposit)
  const floor = Number(order.delivery_floor ?? 0)
  const extras = [
    floor > 0 && `Upstairs: floor ${floor}, ${order.delivery_has_lift ? 'lift' : 'no lift'}`,
    order.wants_assembly && 'Assembly',
    order.wants_sofa_removal && `Take old sofa${order.sofa_removal_seats ? ` (${order.sofa_removal_seats} seats)` : ''}`,
  ].filter(Boolean)
  const note = order.special_instructions?.trim()

  return (
    <li className={`relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2.5 px-4 py-3.5 transition hover:bg-calico-50 @4xl:grid-rows-[auto_1fr] ${COLUMNS}`}>
      {/* Order */}
      <div className="order-1 min-w-0 @4xl:order-none @4xl:row-span-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 @4xl:flex-col @4xl:items-start">
          <Link
            href={`/admin/orders/${order.id}`}
            className="font-mono text-sm font-bold text-ink-900 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ember-700"
          >
            #{shortCode(order.id)}
          </Link>
          <StatusBadge status={order.status} compact />
        </div>
        {placed && (
          <p className="m-0 mt-1 text-xs tabular-nums text-ink-500">
            <span className="whitespace-nowrap">{placed.uk} UK</span><span className="@4xl:hidden"> · </span>
            <span className="whitespace-nowrap @4xl:block">{placed.pk} PK</span>
          </p>
        )}
      </div>

      {/* Customer */}
      <div className="order-3 col-span-2 min-w-0 text-xs text-ink-700 @4xl:order-none @4xl:col-span-1">
        <p className="m-0 break-words text-sm font-semibold text-ink-900">{order.customer_name}</p>
        <a href={`tel:${order.customer_phone.replace(/\s+/g, '')}`} className="relative z-10 -my-3 inline-flex min-h-11 items-center font-semibold tabular-nums text-ink-700 hover:text-ink-900 hover:underline @4xl:my-0 @4xl:min-h-0 @4xl:py-0.5">
          {formatUkMobile(order.customer_phone)}
        </a>
        <p className="m-0 break-words text-ink-500">{order.shipping_address}</p>
      </div>

      {/* What they ordered */}
      <div className="order-4 col-span-2 min-w-0 @4xl:order-none @4xl:col-span-1">
        {order.order_items.length === 0 && <p className="m-0 text-sm text-ink-500">No items</p>}
        <ul className="m-0 list-none space-y-1.5 p-0">
          {order.order_items.map((item, index) => <OrderedItem key={item.id ?? index} item={item} />)}
        </ul>
        {extras.length > 0 && <p className="m-0 mt-1.5 text-xs font-semibold text-ink-700">+ {extras.join(' · ')}</p>}
        {note && <p className="m-0 mt-1.5 line-clamp-3 break-words text-xs text-ink-700"><span className="font-semibold text-ink-900">Note:</span> {note}</p>}
      </div>

      {/* Delivery date */}
      <div className={`order-5 min-w-0 self-center @4xl:order-none @4xl:self-start ${DAY_TONE[delivery.tone]}`}>
        <p className="m-0 flex items-start gap-1.5 text-sm font-bold">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span><span className="sr-only">Delivery date: </span>{delivery.day}</span>
        </p>
        {delivery.note && <p className="m-0 pl-[1.375rem] text-xs">{delivery.note}</p>}
      </div>

      {/* Price */}
      <div className="order-2 text-right tabular-nums @4xl:order-none">
        <p className="m-0 text-base font-bold text-ink-900">{money(order.total_amount)}</p>
        {deposit > 0 && (
          <>
            <p className="m-0 text-xs font-semibold text-green-700">{money(deposit)} deposit</p>
            {order.status !== 'delivered' && order.status !== 'cancelled' && (
              <p className="m-0 text-xs text-ink-700">{money(balance)} to collect</p>
            )}
          </>
        )}
      </div>

      {chat && (
        <a
          href={chat}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp ${firstName(order.customer_name)}`}
          title={`WhatsApp ${firstName(order.customer_name)}`}
          className="relative z-10 order-6 flex h-11 w-11 items-center justify-center justify-self-end rounded-sm bg-[#25D366]/10 text-[#128C7E] transition hover:bg-[#25D366]/20 @4xl:order-none"
        >
          <WhatsAppMark />
        </a>
      )}

      {/* Where it came from, and what has been sent to Meta and Google. Chips
          with an explanation to hover over sit above the row's link. */}
      <div className="order-7 col-span-full flex flex-wrap items-center gap-1.5 @4xl:order-none @4xl:col-[2/-1] [&_[title]]:relative [&_[title]]:z-10">
        <OrderTags order={order} />
        {children}
      </div>
    </li>
  )
}

/** One line of an order: how many of what, in which fabric, built how. */
function OrderedItem({ item }: { item: AdminOrderItemDisplay }) {
  const finish = describeFinish({ ...item, color: item.product_variants?.color })
  const details = describeCustomisation(item.customisation).map(line => `${line.label}: ${line.value}`).join(' · ')
  return (
    <li className="text-sm">
      <p className="m-0 break-words font-semibold text-ink-900">{item.quantity} × {itemTitle(item)}</p>
      {finish.label && (
        <p className={`m-0 text-xs ${finish.chosen ? 'font-semibold text-amber-800' : 'text-ink-500'}`}>
          {finish.label}{finish.code && <span className="font-mono font-normal text-ink-500"> {finish.code}</span>}
        </p>
      )}
      {details && <p className="m-0 line-clamp-3 break-words text-xs text-ink-700">{details}</p>}
    </li>
  )
}
