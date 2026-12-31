// One order per row, the same in both shops: code and stage, who, what they
// ordered, the delivery day, the money, and a WhatsApp button. Columns when
// there is room, a card on a phone. Each shop maps its own order to OrderRow.
import type { ReactNode } from 'react'
import Link from 'next/link'
import { Pill, type Tone } from './ui'

export interface RowItem { key: string; quantity: number; title: string; finish?: string | null; code?: string | null; chosen?: boolean; details?: string | null }
export interface OrderRow {
  id: string
  code: string
  status: string | null
  statusLabel: string
  held?: string | null
  placed: { uk: string; pk: string } | null
  customer: string
  phone?: { text: string; href: string } | null
  place?: string | null
  items: RowItem[]
  extras?: string[]
  note?: string | null
  delivery: { day: string; note: string | null; tone: 'late' | 'soon' | 'set' | 'none' | 'done' }
  total: string
  deposit?: string | null
  balance?: string | null
  whatsapp?: string | null
}

const STATUS_TONE: Record<string, Tone> = { pending_cod: 'action', confirmed: 'ready', processing: 'ready', shipped: 'ready', on_hold: 'quiet', delivered: 'good', cancelled: 'bad' }

/** The stage of an order. Colour and words, the same in every list and on the order itself. */
export function StagePill({ status, label, className }: { status: string | null; label: string; className?: string }) {
  return <Pill dot tone={STATUS_TONE[status ?? 'pending_cod'] ?? 'quiet'} className={className}>{label}</Pill>
}

export function OrderRows({ orders, foot }: { orders: OrderRow[]; foot?: (order: OrderRow) => ReactNode }) {
  return (
    <div className="adm-panel overflow-hidden">
      <div aria-hidden="true" className="adm-order adm-order-head"><span>Order</span><span>Customer</span><span>What they ordered</span><span>Delivery day</span><span className="text-right">Price</span><span /></div>
      <ul className="adm-rows">
        {orders.map((o) => (
          <li key={o.id} className="adm-order">
            <div className="code">
              <Link href={`/admin/orders/${o.id}`}>{o.code}</Link>
              <StagePill status={o.status} label={o.statusLabel} />
              {o.held && <Pill title={o.held}>On hold</Pill>}
              {o.placed && <small><span>{o.placed.uk} UK</span><i className="sep not-italic"> · </i><span>{o.placed.pk} PK</span></small>}
            </div>
            <div className="who">
              <b>{o.customer}</b>
              {o.phone && <a href={o.phone.href}>{o.phone.text}</a>}
              {o.place && <small>{o.place}</small>}
            </div>
            <div className="what">
              {o.items.length === 0 && <small>No items on this order</small>}
              <ul>
                {o.items.map((i) => (
                  <li key={i.key}>
                    <b>{i.quantity} × {i.title}</b>
                    {(i.finish || i.code) && <small data-chosen={i.chosen ? '' : undefined}>{i.finish} {i.code && <span className="font-mono">{i.code}</span>}</small>}
                    {i.details && <small className="line-clamp-3">{i.details}</small>}
                  </li>
                ))}
              </ul>
              {!!o.extras?.length && <small className="extra">{o.extras.join(' · ')}</small>}
              {o.note && <small className="line-clamp-3">Note: {o.note}</small>}
            </div>
            <div className="day" data-tone={o.delivery.tone}>
              <b><span className="sr-only">Delivery day: </span>{o.delivery.day}</b>
              {o.delivery.note && <small>{o.delivery.note}</small>}
            </div>
            <div className="money">
              <b>{o.total}</b>
              {o.deposit && <small className="paid">{o.deposit} deposit</small>}
              {o.balance && <small>{o.balance} to collect</small>}
            </div>
            {o.whatsapp ? (
              <a className="wa" href={o.whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${o.customer.split(/\s+/)[0]}`} title={`WhatsApp ${o.customer.split(/\s+/)[0]}`}><WhatsAppGlyph /></a>
            ) : <span className="wa-none" />}
            {foot && <div className="foot">{foot(o)}</div>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function WhatsAppGlyph({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.04 2a9.9 9.9 0 0 0-8.5 14.96L2 22l5.2-1.5A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3.09.9.92-3-.2-.31a8.2 8.2 0 1 1 6.87 3.74Zm4.5-6.14c-.25-.12-1.46-.72-1.68-.8-.23-.08-.4-.12-.56.12-.17.25-.64.8-.78.97-.15.16-.29.18-.54.06a6.7 6.7 0 0 1-3.35-2.93c-.25-.44.25-.4.72-1.34.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.42h-.48c-.16 0-.43.06-.65.31-.23.25-.86.84-.86 2.05s.88 2.38 1 2.54c.12.17 1.73 2.64 4.2 3.7 1.56.67 2.17.73 2.95.61.47-.07 1.46-.6 1.66-1.17.2-.58.2-1.07.15-1.17-.06-.11-.23-.17-.48-.3Z" />
    </svg>
  )
}
