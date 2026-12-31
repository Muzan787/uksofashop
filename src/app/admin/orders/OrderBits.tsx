// src/app/admin/orders/OrderBits.tsx
//
// The small pieces the orders list and the order page share: the status
// badge, the tags that say where an order came from and what it needs, and
// the WhatsApp mark.
import { StagePill } from '@/components/Admin/kit/OrderRows'
import { Pill } from '@/components/Admin/kit/ui'
import { adminStatusLabel } from '@/utils/adminStatus'

/** `compact` is kept for callers in a narrow column; the pill is the same size everywhere now. */
export function StatusBadge({ status }: { status: string | null; compact?: boolean }) {
  return <StagePill status={status ?? 'pending_cod'} label={adminStatusLabel(status)} />
}

export interface TaggableOrder {
  source: string | null
  utm_source?: string | null
  manual_acquisition_source?: string | null
  gclid?: string | null
  gbraid?: string | null
  wbraid?: string | null
  fbclid?: string | null
  preferred_delivery_date?: string | null
  created_at?: string | null
  status?: string | null
  channel?: string | null
  has_made_to_order?: boolean | null
  is_test?: boolean | null
  test_reason?: string | null
}

/** Where it came from (if not the website), made to order, and Test. */
export function OrderTags({ order, long = false }: { order: TaggableOrder; long?: boolean }) {
  const channel = order.channel ?? (order.source === 'whatsapp' ? 'whatsapp' : null)
  const override = order.manual_acquisition_source?.toLowerCase()
  const google = override === 'google' || (!override && order.utm_source?.toLowerCase() === 'google' && Boolean(order.gclid || order.gbraid || order.wbraid) && !order.fbclid)
  const meta = !google && (override === 'meta' || (!override && ['fb','ig','meta','facebook','instagram'].includes((order.utm_source || '').toLowerCase())))
  const futureRequested = Boolean(order.preferred_delivery_date && order.created_at &&
    Date.parse(order.preferred_delivery_date + 'T12:00:00Z') - Date.parse(order.created_at) > 14 * 86400 * 1000 &&
    !['delivered','cancelled'].includes(order.status || ''))
  return (
    <>
      {channel === 'whatsapp' && <Pill tone="good">WhatsApp</Pill>}
      {channel === 'phone' && <Pill tone="info">Phone</Pill>}
      {!channel && <Pill>Website</Pill>}
      {google && <Pill tone="info">Google ad (click recorded)</Pill>}
      {meta && <Pill tone="info">Meta ad</Pill>}
      {futureRequested && <Pill tone="action">Far-off date, reconfirm</Pill>}
      {order.has_made_to_order && (
        <Pill tone="action">
          {long ? 'Made to order: ring to confirm' : 'Made to order'}
        </Pill>
      )}
      {order.is_test && (
        <Pill title={order.test_reason ?? undefined}>
          {long && order.test_reason ? `Test: ${order.test_reason}` : 'Test'}
        </Pill>
      )}
    </>
  )
}

export function WhatsAppMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.006c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.274.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.045.072.045.419-.1.824zm-3.423-14.416c-6.627 0-12 5.373-12 12s5.373 12 12 12 12-5.373 12-12-5.373-12-12-12zm.029 18.88c-1.161 0-2.305-.292-3.318-.844l-3.677.964.984-3.595c-.607-1.052-.927-2.246-.926-3.468.001-3.825 3.113-6.937 6.937-6.937 3.825 0 6.938 3.112 6.938 6.937 0 3.825-3.113 6.938-6.938 6.938z" />
    </svg>
  )
}

export const money = (n: number | null | undefined) =>
  `£${Number(n ?? 0).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const shortCode = (id: string) => id.substring(0, 8).toUpperCase()
