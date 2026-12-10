// src/utils/orderDeliveryDay.ts
//
// The delivery day of an order, as the orders list says it: a short day and,
// under it, how far off it is. What the day means depends on the status -
// for an open order it is the day to deliver on, for one on hold it is a day
// that is off, and for a delivered one it is the day it actually went.
//
// Pure, so it can be tested. Days are Europe/London days, like every other
// delivery date the shop gives.
import { londonTodayISO } from './delivery'

export interface DeliveryDayOrder {
  status: string | null
  preferred_delivery_date: string | null
  delivered_at: string | null
}

export interface DeliveryDay {
  /** "Sat 12 Dec", "No day yet", or "-" where there is nothing to deliver. */
  day: string
  /** "Tomorrow", "In 9 days", "2 days ago". */
  note: string | null
  /** late: the day has gone and it is still open. soon: today or tomorrow. */
  tone: 'late' | 'soon' | 'set' | 'none' | 'done'
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000

const formatter = (timeZone: string, withYear: boolean) => new Intl.DateTimeFormat('en-GB', {
  timeZone, weekday: 'short', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' as const } : {}),
})
const SHORT = formatter('UTC', false)
const SHORT_YEAR = formatter('UTC', true)
const LONDON_ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' })

/** "Sat 12 Dec", with the year only when it isn't this one. */
function shortDay(iso: string, today: string): string {
  const format = iso.slice(0, 4) === today.slice(0, 4) ? SHORT : SHORT_YEAR
  return format.format(new Date(`${iso}T00:00:00Z`)).replace(/,/g, '')
}

export function orderDeliveryDay(order: DeliveryDayOrder, now: Date = new Date()): DeliveryDay {
  const status = order.status ?? 'pending_cod'
  const today = londonTodayISO(now)
  const wanted = order.preferred_delivery_date && ISO_DATE.test(order.preferred_delivery_date) ? order.preferred_delivery_date : null

  if (status === 'cancelled') return { day: '-', note: null, tone: 'none' }

  if (status === 'delivered') {
    const at = order.delivered_at ? new Date(order.delivered_at) : null
    return at && !Number.isNaN(at.getTime())
      ? { day: shortDay(LONDON_ISO.format(at), today), note: 'Delivered', tone: 'done' }
      : { day: 'Delivered', note: null, tone: 'done' }
  }

  if (status === 'on_hold') {
    return { day: 'To rebook', note: wanted ? `Was ${shortDay(wanted, today)}` : null, tone: 'none' }
  }

  if (!wanted) return { day: 'No day yet', note: null, tone: 'none' }

  const days = Math.round((Date.parse(`${wanted}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)
  const away = days === 0 ? 'Today'
    : days === 1 ? 'Tomorrow'
      : days > 1 ? `In ${days} days`
        : days === -1 ? 'Yesterday' : `${-days} days ago`
  return {
    day: shortDay(wanted, today),
    note: away,
    tone: days < 0 ? 'late' : days <= 1 ? 'soon' : 'set',
  }
}
