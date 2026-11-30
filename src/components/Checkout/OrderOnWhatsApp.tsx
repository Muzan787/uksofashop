'use client'
// src/components/Checkout/OrderOnWhatsApp.tsx
//
// The way out of the checkout form.
//
// Four people reached the delivery form and left without ordering. The form
// is six required fields, a postcode lookup and a "Place Order" button that
// stays grey until the postcode resolves — reasonable for someone who wants
// to type, and a wall for someone who came from a WhatsApp ad and expected
// to talk. Every real sale this shop has made was closed in a chat, so the
// chat has to be offered here, in the checkout itself, with the basket
// already written into the first message.
//
// One component, three sizes, so the cart step, the top of the form and the
// foot of the form can each offer the same door at the weight that suits
// where it stands. The message is built here too, from the basket the
// customer is looking at, so the shop reads "I want to buy the Roma Recliner
// 3 Seater (Grey)" rather than "Hi".

import { ArrowRight } from 'lucide-react'
import WhatsAppIcon from '@/components/Product/WhatsAppIcon'
import LogoHat from '@/components/Season/LogoHat'
import { useWhatsAppCTA } from '@/utils/attribution/useWhatsAppCTA'
import type { DisplayCartItem } from '@/context/CartContext'
import { deliveryBreakdown, NO_EXTRAS, type DeliveryOptions } from '@/constants/delivery'
import { describeBuild } from '@/types/build'
import { describeOptions } from '@/utils/productOptions'
import { isValidUkPostcode, normalisePostcode } from '@/utils/postcode'
import { formatPreferredDeliveryDate, isValidPreferredDeliveryDate } from '@/utils/delivery'
import { formatOfferDeadline } from '@/utils/offers/deadline'
import { useOffer } from '@/components/Offer/OfferProvider'
import { useShopSettings } from '@/components/ShopSettingsProvider'
import type { ShopSettings } from '@/utils/shopSettings'

/** Whole pounds read as whole pounds; anything else gets its pence. */
function pounds(amount: number): string {
  return Number.isInteger(amount)
    ? `£${amount.toLocaleString('en-GB')}`
    : `£${amount.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** "Roma Recliner 3 Seater (Grey · R123)" — the line as the shop needs to read it. */
function describe(item: DisplayCartItem): string {
  const specification = [
    item.fabric_label?.trim() || item.color?.trim() || '',
    item.fabric_code?.trim() || '',
    // Everything /build recorded, so the chat opens with the whole sofa.
    ...describeBuild(item.build).map(line => `${line.label}: ${line.value}`),
    // A bed's size, frame or set, mattress and extras.
    ...describeOptions(item.selections).map(line => `${line.label}: ${line.value}`),
  ].filter(Boolean).join(' · ')
  return specification ? `${item.title} (${specification})` : item.title
}

interface OrderMessageContext {
  /** The product total the customer has seen, after any online offer. */
  total: number
  /** Whether that total already has an offer taken off it. */
  discounted?: boolean
  /**
   * When that offer ends, if the visitor has an open window. Written into the
   * message so the chat carries the real deadline - the one to honour, and no
   * later. Filled from OfferProvider by the component, not by callers.
   */
  offerEndsAt?: string | null
  /** The figures from Admin -> Settings. Filled by the component, not by callers. */
  settings?: ShopSettings
  /** Whatever is in the postcode field, if the customer got that far. */
  postcode?: string
  /** Delivery extras ticked on the form, if any. */
  extras?: DeliveryOptions
  /** The day they asked for on the form, YYYY-MM-DD, if they chose one. */
  preferredDeliveryDate?: string
  /**
   * The distance delivery charge for the checked postcode, in pounds - 0 is
   * free. Undefined until a postcode has been checked, and then nothing is
   * said about delivery cost at all.
   */
  deliveryFee?: number
  /** The band the charge belongs to ("Cornwall"), when there is one. */
  deliveryRegion?: string | null
}

/**
 * The first message of the chat.
 *
 * One item reads as a sentence, because that is how a person would say it.
 * More than one becomes a list. The website price follows so the shop knows
 * what the customer was looking at, and anything the customer had already
 * typed into the form — a postcode, a floor, assembly — comes along rather
 * than being asked for again.
 */
function whatsAppOrderMessage(items: DisplayCartItem[], ctx: OrderMessageContext): string {
  const lines: string[] = []

  if (items.length === 1) {
    const [item] = items
    lines.push(
      item.quantity === 1
        ? `Hi, I want to buy the ${describe(item)}.`
        : `Hi, I want to buy ${item.quantity} x ${describe(item)}.`,
    )
  } else {
    lines.push('Hi, I want to buy:')
    for (const item of items) lines.push(`- ${describe(item)} x ${item.quantity}`)
  }

  lines.push('')
  const until = ctx.discounted && ctx.offerEndsAt ? formatOfferDeadline(ctx.offerEndsAt) : ''
  lines.push(
    `Website ${items.length === 1 && items[0].quantity === 1 ? 'price' : 'total'}: ${pounds(ctx.total)}${
      ctx.discounted ? ` (online offer applied${until ? `, valid until ${until}` : ''})` : ''
    }`,
  )

  if (ctx.postcode && isValidUkPostcode(ctx.postcode)) {
    lines.push(`Postcode: ${normalisePostcode(ctx.postcode)}`)
  }

  // What the website quoted for delivery to that postcode, so the chat starts
  // from the same figure.
  if (typeof ctx.deliveryFee === 'number') {
    lines.push(ctx.deliveryFee > 0
      ? `Delivery: ${pounds(ctx.deliveryFee)}${ctx.deliveryRegion ? ` (${ctx.deliveryRegion})` : ''}`
      : 'Delivery: free')
  }

  const extras = deliveryBreakdown(ctx.extras ?? NO_EXTRAS, ctx.settings).lines
    .map(line => `${line.label}${line.detail ? ` (${line.detail})` : ''}`)
  if (extras.length > 0) lines.push(`Delivery extras: ${extras.join(', ')}`)

  if (ctx.preferredDeliveryDate && isValidPreferredDeliveryDate(ctx.preferredDeliveryDate, undefined, ctx.settings, (ctx.deliveryFee ?? 0) > 0)) {
    lines.push(`Preferred delivery day: ${formatPreferredDeliveryDate(ctx.preferredDeliveryDate)}`)
  }

  return lines.join('\n')
}

interface Props extends OrderMessageContext {
  items: DisplayCartItem[]
  /** Which step of the checkout this stands on — recorded against the enquiry. */
  pageContext: string
  /**
   * `panel`  — a card with a heading, a line of reassurance and the button.
   * `button` — the button alone, full width, for standing beside another.
   * `link`   — one line of text, for the foot of the form.
   * `disc`   — Run 11: the round WhatsApp button (shop green, seasonal cap)
   *            that sits between the total and the main action in the pinned
   *            basket and checkout bars. Same message, same tracking.
   */
  variant: 'panel' | 'button' | 'link' | 'disc'
  className?: string
}

export default function OrderOnWhatsApp({
  items, pageContext, variant, className = '', ...ctx
}: Props) {
  // A single-line basket is a product enquiry with extra steps, and the
  // enquiry row should say which product. A mixed basket has no one answer.
  const only = items.length === 1 ? items[0] : null
  const { active: offerActive, expiresAt } = useOffer()
  const settings = useShopSettings()

  const cta = useWhatsAppCTA({
    message: whatsAppOrderMessage(items, { ...ctx, offerEndsAt: offerActive ? expiresAt : null, settings }),
    pageContext,
    variantId: only?.variant_id,
    productName: only?.title,
  })

  if (variant === 'disc') {
    return (
      <a
        href={cta.href}
        onClick={cta.onClick}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Order on WhatsApp instead"
        data-bar-whatsapp=""
        className={`hover-btn btn-whatsapp shadow-whatsapp relative flex h-12 w-12 shrink-0 items-center justify-center rounded-pill bg-whatsapp text-ink-900 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900 ${className}`}
      >
        <span className="relative inline-flex">
          <LogoHat placement="-left-2 -top-3 h-[16px] w-[20px] -rotate-[18deg]" />
          <WhatsAppIcon className="h-6 w-6" />
        </span>
      </a>
    )
  }

  if (variant === 'link') {
    // Two lines on purpose: the question and the link each fit a 375px
    // screen whole, where one long link wrapped with its icon and arrow
    // pushed to opposite edges.
    return (
      <div className={`text-center ${className}`}>
        <p className="m-0 text-caption text-ink-500">Rather not fill this in?</p>
        <a
          href={cta.href}
          onClick={cta.onClick}
          target="_blank"
          rel="noopener noreferrer"
          className="hover-link inline-flex min-h-11 items-center gap-2 text-body-sm font-semibold text-whatsapp-dark no-underline"
        >
          <WhatsAppIcon className="h-4 w-4 shrink-0" />
          Order on WhatsApp instead
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        </a>
      </div>
    )
  }

  const button = (
    <a
      href={cta.href}
      onClick={cta.onClick}
      target="_blank"
      rel="noopener noreferrer"
      className={`hover-btn btn-whatsapp shadow-whatsapp flex min-h-14 w-full items-center justify-center gap-3 rounded-pill bg-whatsapp px-5 text-center font-data text-eyebrow font-bold uppercase tracking-[0.08em] text-ink-900 no-underline ${
        variant === 'button' ? className : ''
      }`}
    >
      <WhatsAppIcon className="h-5 w-5 shrink-0" />
      Order on WhatsApp
    </a>
  )

  if (variant === 'button') return button

  return (
    <div className={`rounded-md border border-whatsapp/40 bg-whatsapp/[0.08] p-4 sm:p-5 ${className}`}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-pill bg-whatsapp text-ink-900">
          <WhatsAppIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-body font-bold leading-snug text-ink-900">
            Prefer to skip the form? Order on WhatsApp instead
          </p>
          <p className="m-0 mt-1 text-caption leading-relaxed text-ink-500">
            One tap sends us your basket. We confirm the details and delivery with you in the
            chat — and you still pay nothing until your sofa arrives.
          </p>
        </div>
      </div>
      <div className="mt-4">{button}</div>
    </div>
  )
}
