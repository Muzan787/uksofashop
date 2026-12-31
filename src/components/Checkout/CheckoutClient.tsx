'use client'
import { trackJourney } from '@/utils/journey'

import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { googleSessionCapture } from '@/utils/googleSessionClient'
import Image from 'next/image'
import Link from 'next/link'
import {
  ShoppingBag, Plus, Minus,
  ArrowLeft, ArrowRight, Truck, Wallet, ShieldCheck,
  Loader2,
  MapPin, Check, Search,
  ChevronDown, Landmark,
  Phone, AlertTriangle, MessageCircle,
} from 'lucide-react'
import { useCart, type DisplayCartItem } from '@/context/CartContext'
import {
  placeOrder,
  checkDeliveryPostcode,
  type DeliveryCheckResult,
} from '@/app/actions/checkout'
import { quoteOffer } from '@/app/actions/offer'
import {
  trackOrderPlaced,
  trackInitiateCheckout,
  setMetaIdentity,
  type TrackedItem,
} from '@/utils/tracking'
import { CANCELLATION, DELIVERY_CHARGE_NOTE, PROMISES } from '@/constants/promises'
import { hasPersonalisedLine } from '@/utils/cancellationRights'
import { hasDepositLine } from '@/constants/deposit'
import { buildSnapshot, describeBuild } from '@/types/build'
import { describeOptions } from '@/utils/productOptions'
import { isValidUkMobile, UK_MOBILE_ERROR } from '@/utils/phone'
import {
  DELIVERY_AREA_NOTE, NO_EXTRAS, RE_DELIVERY_FEE,
  deliveryBreakdown, deliveryTotal, floorName, sofaRemovalFee, sofaRemovalPriceSentence,
  type DeliveryOptions,
} from '@/constants/delivery'
import { isValidUkPostcode, lookupAddresses, normalisePostcode } from '@/utils/postcode'
import { preferredDeliveryDateProblem } from '@/utils/delivery'
import { isRomaProduct } from '@/constants/romaAvailability'
import { useShopSettings } from '@/components/ShopSettingsProvider'
import { gbpFigure } from '@/utils/shopSettings'
import { useWhatsAppCTA } from '@/utils/attribution/useWhatsAppCTA'
import CartStep from './CartStep'
import CartDeliveryCheck from './CartDeliveryCheck'
import { DELIVERY_STEP_HREF, stepFromSearch } from '@/utils/checkoutStep'
import { clearSubmissionKey, submissionKey } from '@/utils/submissionKey'
import Skeleton from '@/components/UI/Skeleton'
import { createCartDeliveryLookup, type CartLookupState } from '@/utils/cartDeliveryLookup'
import Steps from './Steps'
import Field from '@/components/UI/Field'
import CheckoutBar, { BAR_ACTION } from './CheckoutBar'
import { useSeasonPhase } from '@/components/Season/useSeasonPhase'
import SuccessStep from './SuccessStep'
import AdsPurchaseConversion from './AdsPurchaseConversion'
import OfferCode from './OfferCode'
import OrderOnWhatsApp from './OrderOnWhatsApp'
import DeliveryDateField from './DeliveryDateField'
import CheckoutRecoveryOptIn from './CheckoutRecoveryOptIn'
import { useOffer } from '@/components/Offer/OfferProvider'
import OfferEndsIn from '@/components/Offer/OfferEndsIn'
import { formatOfferDeadline } from '@/utils/offers/deadline'
import { emitGoogleOrder, emitGoogleEvent, googleBasket, GOOGLE_GTM_ENABLED, GOOGLE_GTM_QA_ENABLED } from '@/utils/googleMeasurement'

// ─── Types ────────────────────────────────────────────────────────────────────
import type { Step } from './Steps'
import type { OfferQuote } from '@/types/offers'

/**
 * Cart lines in the shape the pixel and GA4 want. variant_id is the same id
 * the Merchant feed publishes as <g:id>, which is what lets a dynamic ad
 * retarget the exact sofa in someone's basket.
 */
/** The delivery form, so the pinned bar's Place order can submit it. */
const CHECKOUT_FORM_ID = 'checkout-details'

function toTrackedItems(items: DisplayCartItem[]): TrackedItem[] {
  return items.map(i => ({
    variantId: i.variant_id,
    title: i.title,
    price: i.price,
    quantity: i.quantity,
  }))
}

/** Only identities/quantities go to the offer/order authority, never prices. */
function toOfferItems(items: DisplayCartItem[]) {
  return items.map(i => ({
    variant_id: i.variant_id,
    quantity: i.quantity,
    fabric_id: i.fabric_id ?? null,
    // A bed's extras are part of what the line costs, so the quote needs
    // them too. Left off lines without any, which is every sofa.
    ...(i.addon_ids?.length ? { addon_ids: i.addon_ids } : {}),
  }))
}

/**
 * The same, plus the build on lines that came from /build - which only the
 * order needs. The offer quote and the recovery lead work from identities
 * alone, and the recovery route's schema is strict about it.
 */
function toOrderItems(items: DisplayCartItem[]) {
  return items.map(i => ({
    ...toOfferItems([i])[0],
    customisation: i.build ? buildSnapshot(i.build) : null,
  }))
}

/** A quote is valid only for the exact basket identities and quantities it saw. */
function basketOfferKey(items: DisplayCartItem[]): string {
  return items
    .map(i => `${i.variant_id}:${i.fabric_id ?? ''}:${[...(i.addon_ids ?? [])].sort().join(',')}:${i.quantity}`)
    .sort()
    .join('|')
}

interface FormState {
  customerName: string
  customerEmail: string
  customerPhone: string
  postcode: string
  shippingAddress: string
  specialInstructions: string
  /** YYYY-MM-DD, or '' for as soon as possible. See DeliveryDateField. */
  preferredDeliveryDate: string
}

interface FieldError { [key: string]: string }

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  WHY THIS FILE NO LONGER STYLES ITSELF INLINE
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Every rule here used to be an inline `style` object — a hundred and four of
 * them, on the one page where a mistake costs an order rather than a
 * compliment. They were not merely verbose: inline styles were breaking things
 * in two ways a class cannot break.
 *
 * THEY BEAT THE BREAKPOINTS. An inline declaration outranks every class
 * selector, so a responsive class beside it can never win. The grid holding
 * the form and the order summary carried `gridTemplateColumns: 'auto'` inline
 * next to `lg:grid-cols-[1fr_340px]` — so the two-column layout never applied
 * at any width, and the summary dropped underneath the form on desktop. There
 * is a comment on the payment cards below warning about exactly this trap; the
 * grid two hundred lines further down had already fallen into it.
 *
 * THEY MADE COLOURS BY STRING CONCATENATION. `${ACCENT}08` was meant to read as
 * Ember at 3% — but ACCENT was `var(--color-ember-500)`, and gluing hex digits
 * onto a var() produces `var(--color-ember-500)08`, which is not a colour, so
 * the browser discards the declaration entirely. Three surfaces were affected
 * and all three had been invisible since the day they were written: the tint on
 * a ticked delivery extra, the highlight on the selected address, and both the
 * background and the border of the panel stating the total due on delivery —
 * which is the number the customer came to the page to find. Written as
 * `bg-ember-500/[0.07]` the same intent cannot fail to parse.
 *
 * One inline style survives, at the header rule: a background-image built from
 * --grad-rule, which has no utility of its own.
 */

// ─── The one bespoke input on the page ────────────────────────────────────────
// text-body (16px), not text-body-sm: iOS Safari zooms the whole page when a
// focused field is set smaller than 16px, and the postcode was the one field
// on the checkout still doing it.
const FIELD_SHELL =
  'w-full rounded-sm border-[1.5px] bg-calico-50 py-3 pl-8 pr-4 text-body text-ink-900 ' +
  'outline-none transition-[border-color] duration-swift ease-out-expo'

function fieldClass(error: boolean): string {
  return `${FIELD_SHELL} ${
    error ? 'border-rust-700' : 'border-calico-300 focus:border-ember-700'
  }`
}

// ─── Optional delivery extra ──────────────────────────────────────────────────
function ExtraOption({
  checked, onToggle, title, note, price, priceIsFrom = false, priceUnit, children,
}: {
  checked: boolean
  onToggle: (on: boolean) => void
  title: string
  note: string
  price: number
  priceIsFrom?: boolean
  /** Shown after the price when it is not yet the total, e.g. "up to 5 seats". */
  priceUnit?: string
  children?: React.ReactNode
}) {
  return (
    <div
      className={`rounded-sm border-[1.5px] px-4 py-3 transition-[border-color,background-color] duration-swift ease-out-expo ${
        checked ? 'border-ember-500 bg-ember-500/[0.06]' : 'border-calico-300 bg-calico-50'
      }`}
    >
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={e => onToggle(e.target.checked)}
          className="h-11 w-11 shrink-0 cursor-pointer accent-ember-500"
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-body-sm font-bold text-ink-900">{title}</span>
            <span className="shrink-0 text-body-sm font-extrabold text-ember-700">
              {priceIsFrom && (
                <span className="font-data text-caption font-semibold text-ink-500">from </span>
              )}
              £{price.toFixed(2)}
              {priceUnit && (
                <span className="font-data text-caption font-semibold text-ink-500"> {priceUnit}</span>
              )}
            </span>
          </span>
          <span className="mt-1 block text-caption leading-relaxed text-ink-500">{note}</span>
        </span>
      </label>
      {checked && children}
    </div>
  )
}

// ─── Order summary sidebar ────────────────────────────────────────────────────
function OrderSummary({
  compact = false,
  extras = NO_EXTRAS,
  offer = null,
  deliveryStatus = null,
  distance = null,
}: {
  compact?: boolean
  extras?: DeliveryOptions
  offer?: OfferQuote | null
  deliveryStatus?: DeliveryCheckResult['status'] | null
  /** The distance charge for the postcode checked, once there is one. */
  distance?: { fee: number; region: string | null } | null
}) {
  const { cartItems, totalAmount } = useCart()
  // The figures from Admin -> Settings, the same row place_order charges from.
  const shop = useShopSettings()
  const { lines: extraLines, total: delivery } = deliveryBreakdown(extras, shop)
  const discount = offer?.valid ? offer.discountAmount : 0
  const distanceFee = distance?.fee ?? 0
  const grandTotal = Math.max(0, totalAmount - discount) + delivery + distanceFee
  const quoteRequired = deliveryStatus === 'custom_quote'

  return (
    <div
      data-ground="dark"
      className={`rounded-md border border-calico-50/[0.06] bg-ink-900 ${compact ? 'px-4 py-3.5' : 'p-5'}`}
    >
      {!compact && (
        <div className="mb-4 font-data text-eyebrow font-bold uppercase tracking-[0.2em] text-ember-300">
          Order Summary
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3">
        {cartItems.map((item, i) => (
          <div key={`${item.variant_id}-${i}`} className="flex items-center gap-3">
            <div className="relative h-[46px] w-[46px] shrink-0 overflow-hidden rounded-sm bg-ink-900">
              <Image
                src={item.image_url || '/placeholder.svg'}
                alt={item.title}
                fill
                sizes="46px"
                className="object-cover"
              />
              <div className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-pill bg-ember-500 text-caption font-bold text-ink-900">
                {item.quantity}
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-caption font-semibold leading-snug text-calico-300">{item.title}</div>
              <div className="mt-0.5 break-words text-caption leading-snug text-calico-300">
                {item.fabric_label || item.color}
                {item.fabric_code && (
                  <span className="font-data text-ember-300"> · {item.fabric_code}</span>
                )}
              </div>
              {(item.build || item.selections) && (
                <ul className="m-0 mt-1 list-none p-0 text-caption leading-snug text-calico-300/80">
                  {[...describeBuild(item.build), ...describeOptions(item.selections)].map(line => (
                    <li key={line.label} className="break-words">
                      <span className="text-calico-300">{line.label}:</span> {line.value}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {/* Run 11: each line's list price struck and the price paid, from
                the database's own split of the offer (offer.lineDiscounts). */}
            {(() => {
              const list = item.price * item.quantity
              const cut = offer?.valid ? offer.lineDiscounts?.[i] ?? 0 : 0
              return cut >= 1 ? (
                <div className="flex shrink-0 flex-col items-end font-data tnum text-caption leading-tight">
                  <s className="text-calico-300/80"><span className="sr-only">Listed </span>£{list.toFixed(0)}</s>
                  <span className="font-bold text-calico-50">£{(list - cut).toFixed(0)}</span>
                </div>
              ) : (
                <div className="font-data tnum shrink-0 text-caption font-bold text-calico-50">£{list.toFixed(0)}</div>
              )
            })()}
          </div>
        ))}
      </div>

      <div className="mb-4 rounded-sm bg-sage-700 p-4">
        <p className="m-0 flex items-center gap-2 text-body-sm font-semibold text-calico-50">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-sage-300" />
          Nothing to pay today
        </p>
        <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          {[
            'No card details needed',
            'Nothing leaves your account now',
            quoteRequired
              ? 'We confirm the delivery charge before taking a non-mainland order'
              : 'Pay cash or by bank transfer when it arrives',
          ].map(line => (
            <li key={line} className="flex items-start gap-2 text-caption leading-relaxed text-sage-50">
              <Check aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0 text-sage-300" />
              {line}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2 border-t border-calico-50/[0.07] pt-3">
        <div className="flex justify-between text-caption text-calico-300">
          <span>Subtotal</span>
          <span className="font-data tnum">£{totalAmount.toFixed(2)}</span>
        </div>
        {offer?.valid && (
          <div className="flex justify-between gap-3 text-caption text-calico-300">
            <span className="min-w-0">
              {offer.offerSource === 'paid_entitlement'
                ? 'Online offer'
                : `Offer${offer.normalizedCode ? ` · ${offer.normalizedCode}` : ''}`}
              {discount > 0 && <OfferEndsIn />}
            </span>
            <span className="font-data tnum shrink-0 font-bold text-sage-300">
              {discount > 0 ? `−£${discount.toFixed(2)}` : '£0.00'}
            </span>
          </div>
        )}
        {/* Free to most of the UK; Devon, Cornwall and the far north of
            Scotland pay by distance (utils/deliveryFee). Until a postcode is
            checked the row says so, so the charge is never a surprise. */}
        <div className="flex justify-between gap-3 text-caption text-calico-300">
          <span className="min-w-0">
            {quoteRequired
              ? 'Delivery · Custom quote'
              : distanceFee > 0
                ? `Delivery · ${distance?.region ?? 'your area'}`
                : distance
                  ? 'Delivery'
                  : 'Delivery · most of the UK'}
          </span>
          <span className={`font-data tnum shrink-0 font-bold ${quoteRequired ? 'text-ember-300' : distanceFee > 0 ? 'text-calico-50' : 'text-sage-300'}`}>
            {quoteRequired ? 'TO CONFIRM' : distanceFee > 0 ? `£${distanceFee.toFixed(2)}` : 'FREE'}
          </span>
        </div>
        {!quoteRequired && !distance && (
          <p className="m-0 text-caption leading-relaxed text-calico-300/80">
            {DELIVERY_CHARGE_NOTE}
          </p>
        )}

        {extraLines.map(line => (
          <div key={line.key} className="flex justify-between gap-3 text-caption text-calico-300">
            <span className="min-w-0">
              {line.label}
              {line.detail && <span> · {line.detail}</span>}
            </span>
            <span className="font-data tnum shrink-0 text-calico-50">£{line.amount.toFixed(2)}</span>
          </div>
        ))}

        <div className="mt-1 flex justify-between gap-3 border-t border-calico-50/[0.07] pt-2 text-body font-extrabold text-calico-50">
          <span>{quoteRequired ? 'Current online subtotal' : 'Total due on delivery'}</span>
          <span className="font-data tnum shrink-0 text-ember-300">£{grandTotal.toFixed(2)}</span>
        </div>
        {quoteRequired && (
          <p className="m-0 text-caption leading-relaxed text-calico-300">
            Your product offer stays applied. A delivery charge is agreed separately before an order is taken.
          </p>
        )}
      </div>

      {!compact && (
        <div className="mt-4 flex flex-col gap-2 border-t border-calico-50/[0.06] pt-4">
          {([
            [ShieldCheck, PROMISES.guarantee.short],
            [Truck, quoteRequired ? 'Non-mainland delivery is confirmed by quote first' : PROMISES.delivery.short],
          ] as const).map(([Icon, text]) => (
            <div key={text} className="flex items-center gap-2">
              <Icon aria-hidden="true" className="h-3 w-3 shrink-0 text-ember-300" />
              <span className="text-caption text-calico-300">{text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── STEP 2: Delivery details ─────────────────────────────────────────────────
function DetailsStep({
  onBack, onSuccess, extras, setExtras, form, setForm,
  offer, offerCodeInput, setOfferCodeInput, appliedPromotionCode,
  offerPending, offerError, onApplyOffer,
  deliveryCheck, setDeliveryCheck, onBusyChange,
}: {
  /** Run 11: tells the pinned bar when the order is being placed or the postcode checked. */
  onBusyChange?: (busy: 'placing' | 'checking' | null) => void
  onBack: () => void
  onSuccess: (id: string, postcode: string, amount: number, preferredDeliveryDate: string | null) => void
  extras: DeliveryOptions
  setExtras: (next: DeliveryOptions) => void
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  offer: OfferQuote | null
  offerCodeInput: string
  setOfferCodeInput: (next: string) => void
  appliedPromotionCode: string | null
  offerPending: boolean
  offerError: string
  onApplyOffer: () => void
  deliveryCheck: DeliveryCheckResult | null
  setDeliveryCheck: React.Dispatch<React.SetStateAction<DeliveryCheckResult | null>>
}) {
  const { cartItems, totalAmount, clearCart } = useCart()
  // A basket row the customer shaped: a fabric they picked, or a build they
  // sent through /build. This decides two separate things that happen to
  // coincide - whether we ring them before anything is made, and whether the
  // cancellation notice applies - and the test for the second one lives in
  // utils/cancellationRights.ts rather than here.
  const madeToOrder = hasPersonalisedLine(cartItems)
  const hasRoma = cartItems.some(item => isRomaProduct(item.title))
  const shop = useShopSettings()
  const extrasTotal = deliveryTotal(extras, shop)
  const offerDiscount = offer?.valid ? offer.discountAmount : 0
  const distanceFee = deliveryCheck?.status === 'mainland' ? deliveryCheck.fee : 0
  const grandTotal = Math.max(0, totalAmount - offerDiscount) + extrasTotal + distanceFee
  // The visitor's offer window, for the deadline the delivery-quote message
  // carries into WhatsApp.
  const offerWindow = useOffer()

  const [errors, setErrors] = useState<FieldError>({})
  // Whether "Choose a day" is open. Kept apart from the date itself so a
  // customer can open the calendar before they have picked anything.
  const [choosingDate, setChoosingDate] = useState(Boolean(form.preferredDeliveryDate))
  // Optional delivery services stay out of the initial visual path. Existing
  // selections reopen the panel automatically when a customer comes back.
  const [deliveryOptionsOpen, setDeliveryOptionsOpen] = useState(
    extras.floor > 0 || extras.assembly || extras.sofaRemoval,
  )
  const [pending, setPending] = useState(false)
  const [serverError, setServerError] = useState('')
  const [checkingDelivery, setCheckingDelivery] = useState(false)
  const submitInFlight = useRef(false)

  const [addresses, setAddresses] = useState<string[]>([])
  /** The address list couldn't be had, so the shopper types theirs. Stays true until a list does arrive. */
  const [typeAddress, setTypeAddress] = useState(false)
  const [searchingPostcode, setSearchingPostcode] = useState(false)
  const [confirmed, setConfirmed] = useState<string | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)

  const set = (k: keyof FormState) => (v: string) => {
    setForm(f => ({ ...f, [k]: v }))
    if (errors[k]) setErrors(e => { const n = { ...e }; delete n[k]; return n })
  }

  const setPostcode = (value: string) => {
    set('postcode')(value.toUpperCase())
    setDeliveryCheck(null)
    setConfirmed(null)
    setAddresses([])
    setDropdownOpen(false)
    setServerError('')
  }

  // The address as it stands right now, read inside the postcode effect below
  // without becoming one of its dependencies. Listing form.shippingAddress
  // there would restart the debounced postcode lookup on every keystroke in
  // the address field; the effect only needs to know whether the field is
  // empty at the moment the lookup returns.
  const shippingAddressRef = useRef(form.shippingAddress)
  useEffect(() => { shippingAddressRef.current = form.shippingAddress }, [form.shippingAddress])

  useEffect(() => {
    const raw = form.postcode.trim()
    if (!isValidUkPostcode(raw)) {
      setCheckingDelivery(false)
      return
    }

    let cancelled = false
    const timer = window.setTimeout(() => {
      setCheckingDelivery(true)
      void checkDeliveryPostcode(raw)
        .then(async result => {
          if (cancelled) return
          setDeliveryCheck(result)
          if (result.status === 'mainland') {
            setConfirmed(result.postcode)
            // A valid mainland postcode is enough information to help. Do the
            // address lookup automatically instead of making the shopper
            // discover that "Find" is a second required action. Manual address
            // entry remains available if Homedata returns nothing.
            try {
              const found = await lookupAddresses(result.postcode)
              if (cancelled) return
              setAddresses(found)
              setTypeAddress(false)
              if (found.length > 0 && !shippingAddressRef.current.trim()) setDropdownOpen(true)
            } catch {
              if (cancelled) return
              setAddresses([])
              setTypeAddress(true)
            }
          } else {
            setConfirmed(null)
            setAddresses([])
          }
        })
        .catch(() => {
          if (!cancelled) setDeliveryCheck(null)
        })
        .finally(() => {
          if (!cancelled) setCheckingDelivery(false)
        })
    }, 250)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [form.postcode, setDeliveryCheck])

  const validate = (): boolean => {
    const errs: FieldError = {}
    // Run 23: in the order the fields now appear, so the first one is the first to fix.
    if (!isValidUkPostcode(form.postcode)) errs.postcode = 'Please enter a valid UK postcode'
    if (form.shippingAddress.trim().length < 5) errs.shippingAddress = 'Please enter your full delivery address'
    if (form.customerName.trim().length < 2) errs.customerName = 'Please enter your full name'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customerEmail)) errs.customerEmail = 'Please enter a valid email address'
    if (!isValidUkMobile(form.customerPhone)) errs.customerPhone = UK_MOBILE_ERROR
    // "Choose a day" with no day chosen is not an order for as soon as
    // possible - it is a question left unanswered, so it is asked again.
    if (choosingDate && !form.preferredDeliveryDate) errs.preferredDeliveryDate = 'Pick a day, or choose "As soon as possible"'
    else if (form.preferredDeliveryDate) {
      // Never a Monday; and later in a charged area, which takes 5-7 days.
      const problem = preferredDeliveryDateProblem(form.preferredDeliveryDate, undefined, shop, distanceFee > 0)
      if (problem) errs.preferredDeliveryDate = problem
    }
    setErrors(errs)
    const first = Object.keys(errs)[0]
    if (first) focusField(first)
    return Object.keys(errs).length === 0
  }

  // Run 11 (owner rule 29): pressing Place order with something missing turns
  // the fields red and takes the customer to the first one, which is focused so
  // the keyboard opens on it. Centred, so neither the header nor the pinned bar
  // covers it.
  const focusField = (name: string) => {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>(
        `#${CHECKOUT_FORM_ID} [name="${name}"], #${CHECKOUT_FORM_ID} [data-field="${name}"]`,
      )
      if (!el) return
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.focus({ preventScroll: true })
    }, 60)
  }

  useEffect(() => {
    onBusyChange?.(pending ? 'placing' : checkingDelivery ? 'checking' : null)
  }, [pending, checkingDelivery, onBusyChange])

  const handleFindAddress = async () => {
    if (!isValidUkPostcode(form.postcode)) {
      setErrors(e => ({ ...e, postcode: 'Please enter a valid UK postcode first.' }))
      return
    }

    setSearchingPostcode(true)
    setErrors(e => { const n = { ...e }; delete n.postcode; return n })
    setAddresses([])

    try {
      const decision = await checkDeliveryPostcode(form.postcode)
      setDeliveryCheck(decision)

      if (decision.status === 'invalid') {
        setConfirmed(null)
        setErrors(e => ({ ...e, postcode: decision.message }))
        return
      }
      if (decision.status === 'custom_quote') {
        setConfirmed(null)
        return
      }

      setConfirmed(decision.postcode)
      // Run 28: the postcode is good even when the address company has no
      // list for it, or isn't answering. That used to turn the postcode red,
      // so shoppers pressed Find again and again (254 presses in 101 visits,
      // none of which returned an address). Now they are simply asked to type.
      try {
        const matches = await lookupAddresses(decision.postcode)
        setAddresses(matches)
        setTypeAddress(false)
        // GOV.UK's postcode pattern is postcode -> immediately choose the
        // returned address. Opening the list here removes a redundant extra tap
        // after "Find address" while keeping manual entry available below.
        setDropdownOpen(matches.length > 0)
      } catch {
        setTypeAddress(true)
        focusField('shippingAddress')
      }
    } catch {
      setErrors(e => ({ ...e, postcode: 'We could not check that postcode just now. Please try again.' }))
    } finally {
      setSearchingPostcode(false)
    }
  }

  const quoteItemLines = cartItems.map(item => {
    const configuration = [
      item.fabric_label || item.color,
      item.fabric_code ? `code ${item.fabric_code}` : '',
      ...describeBuild(item.build).map(line => `${line.label}: ${line.value}`),
      ...describeOptions(item.selections).map(line => `${line.label}: ${line.value}`),
    ].filter(Boolean).join(', ')
    return `- ${item.title}${configuration ? ` (${configuration})` : ''} x ${item.quantity}`
  }).join('\n')
  const quoteOfferContext = offer?.valid
    ? offerDiscount > 0
      ? `£${offerDiscount.toFixed(0)} product/order offer currently applied${
          offerWindow.active && offerWindow.expiresAt ? `, valid until ${formatOfferDeadline(offerWindow.expiresAt)}` : ''
        }`
      : 'Offer checked; no product discount applies to this basket'
    : 'No online product offer currently applied'
  const quoteExtras = deliveryBreakdown(extras, shop).lines
    .map(line => `${line.label}${line.detail ? ` (${line.detail})` : ''}`)
    .join(', ') || 'None selected'
  const quoteMessage = [
    "Hi, I'd like a delivery quote for my order.",
    '',
    `Postcode: ${normalisePostcode(form.postcode)}`,
    '',
    'Items:',
    quoteItemLines || '- Basket details available in checkout',
    '',
    `Current online offer: ${quoteOfferContext}`,
    `Selected delivery extras: ${quoteExtras}`,
    '',
    'Please let me know the delivery charge and whether delivery is available.',
  ].join('\n')
  const deliveryQuoteCta = useWhatsAppCTA({
    message: quoteMessage,
    pageContext: 'checkout_delivery_quote',
    acquisition: false,
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitInFlight.current || offerPending || !validate()) return

    setServerError('')

    let currentDecision = deliveryCheck
    if (currentDecision?.postcode !== normalisePostcode(form.postcode)) {
      setCheckingDelivery(true)
      try {
        currentDecision = await checkDeliveryPostcode(form.postcode)
        setDeliveryCheck(currentDecision)
      } catch {
        setServerError('We could not confirm delivery for that postcode right now. Please try again.')
        setCheckingDelivery(false)
        return
      }
      setCheckingDelivery(false)
    }

    if (!currentDecision || currentDecision.status !== 'mainland') {
      if (currentDecision?.status === 'invalid') {
        setErrors(e => ({ ...e, postcode: currentDecision?.message || 'Please enter a valid UK postcode' }))
        focusField('postcode')
      }
      if (currentDecision?.status === 'custom_quote') {
        document.querySelector('[data-delivery-quote]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
      if (currentDecision?.status === 'unavailable') setServerError(currentDecision.message)
      return
    }
    // The postcode may only just have been checked, and a charged area moves
    // the first day a customer can choose.
    if (form.preferredDeliveryDate) {
      const problem = preferredDeliveryDateProblem(form.preferredDeliveryDate, undefined, shop, currentDecision.fee > 0)
      if (problem) {
        setErrors(e => ({ ...e, preferredDeliveryDate: problem }))
        focusField('preferredDeliveryDate')
        return
      }
    }
    // The total as the database will compute it - with the distance charge
    // for the postcode just confirmed, which may not be the one the screen
    // last rendered.
    const expectedTotal = Math.max(0, totalAmount - offerDiscount) + extrasTotal + currentDecision.fee

    submitInFlight.current = true
    trackJourney('order_submit', {surface:'checkout',step:'delivery'})
    setPending(true)
    emitGoogleEvent('add_shipping_info',googleBasket(toTrackedItems(cartItems).map(i=>({item_id:i.variantId,item_name:i.title,price:i.price,quantity:i.quantity})),offerDiscount),{surface:'checkout',step:'mainland_accepted'})

    setMetaIdentity({
      email: form.customerEmail,
      phone: form.customerPhone,
      name: form.customerName,
      postcode: form.postcode,
    })

    const fd = new FormData()
    Object.entries(form).forEach(([k, v]) => fd.append(k, v))

    // Run 16 order backstop: give the GA4 session one last chance to reach
    // the consent receipt before the order (and its server-side purchase)
    // exists. Consented visitors only; capped at 1.2 s so checkout never waits.
    await Promise.race([googleSessionCapture.attempt('order'), new Promise(r => setTimeout(r, 1200))]).catch(() => {})

    const items = toOrderItems(cartItems)
    try {
      // The same basket and details carry the same key, so pressing again after
      // a lost connection shows the order already made, never a second one.
      const key = submissionKey([items, form, extras, appliedPromotionCode, expectedTotal])
      const res = await placeOrder(fd, items, expectedTotal, extras, appliedPromotionCode, key)

      if (res?.error) {
        trackJourney('order_submit_failed',{surface:'checkout',outcome:'failed',error_code:'server_error'})
        setServerError(res.error)
        setPending(false)
        submitInFlight.current = false
      } else if (res?.success) {
        trackJourney('order_saved',{surface:'checkout',outcome:'success'})
        emitGoogleOrder(res.googleReceipt)
        trackOrderPlaced(res.orderId, res.total, toTrackedItems(cartItems))
        clearSubmissionKey()
        clearCart()
        onSuccess(res.orderId, form.postcode.toUpperCase(), res.total, form.preferredDeliveryDate || null)
      } else {
        trackJourney('order_submit_failed',{surface:'checkout',outcome:'failed',error_code:'unknown'})
        setServerError('We could not place the order right now. Please try again.')
        setPending(false)
        submitInFlight.current = false
      }
    } catch {
      trackJourney('order_submit_failed',{surface:'checkout',outcome:'failed',error_code:'server_error'})
      setServerError('We lost the connection before we could confirm your order. Please press Place order again. If it already went through, you will see that order, not a second one.')
      setPending(false)
      submitInFlight.current = false
    }
  }

  const customQuote = deliveryCheck?.status === 'custom_quote'

  return (
    <form id={CHECKOUT_FORM_ID} onSubmit={handleSubmit} noValidate>
      <button
        type="button"
        onClick={onBack}
        // min-h-11 and a touch of horizontal padding: this was a 17px-tall
        // strip of text, the smallest control on the checkout.
        className="-ml-1 mb-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 border-0 bg-transparent px-1 text-caption text-ink-500"
      >
        <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" /> Back to Cart
      </button>

      {/* Run 23: what is being ordered and what is paid, first. This replaces
          the separate reassurance strip (the same words now sit in this row)
          and, on phones, the WhatsApp link at the top: the pinned bar already
          carries the WhatsApp button, so there is one way out, not two.
          Tablets and laptops keep the full WhatsApp panel (no pinned bar). */}
      <div data-checkout-chosen="" className="mb-4 flex items-center gap-3 rounded-sm border border-sage-300 bg-sage-50 px-3 py-2.5">
        {cartItems[0]?.image_url && (
          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-sm bg-calico-200">
            <Image src={cartItems[0].image_url} alt="" fill sizes="48px" className="object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          {/* Run 23.1: the full name wraps (it was cut to "Bishop U-Sh..."), with the quantity. */}
          <p className="m-0 break-words text-body-sm font-semibold leading-snug text-ink-900">
            {(cartItems[0]?.quantity ?? 1) > 1 ? `${cartItems[0]?.quantity} × ` : ''}{cartItems[0]?.title}{cartItems.length > 1 ? ` + ${cartItems.length - 1} more` : ''}
          </p>
          <p className="m-0 break-words text-caption leading-snug text-ink-500">
            {[cartItems[0]?.fabric_label?.trim() || cartItems[0]?.color?.trim(), cartItems[0]?.fabric_code].filter(Boolean).join(' · ') || 'Your basket'}
          </p>
        </div>
        <div className="shrink-0 text-right leading-tight">
          <p className="m-0 font-data text-body font-bold tabular-nums text-ink-900">£{grandTotal.toFixed(Number.isInteger(grandTotal) ? 0 : 2)}{customQuote ? '+' : ''}</p>
          {/* Run 23.1: the figure is the order total. With a deposit fabric the
              deposit is agreed on the call and comes off it, so this is not the
              "balance"; before the postcode is checked it is before delivery. */}
          <p className="m-0 text-caption text-sage-800">
            {customQuote ? 'before delivery quote'
              : deliveryCheck?.status !== 'mainland' ? 'before delivery'
              : hasDepositLine(cartItems) ? 'order total · deposit on the call'
              : 'pay on delivery · no card'}
          </p>
        </div>
      </div>

      <OrderOnWhatsApp
        variant="panel"
        className="mb-6 hidden sm:block"
        items={cartItems}
        total={Math.max(0, totalAmount - offerDiscount)}
        discounted={offerDiscount > 0}
        postcode={form.postcode}
        extras={extras}
        preferredDeliveryDate={form.preferredDeliveryDate || undefined}
        deliveryFee={deliveryCheck?.status === 'mainland' ? deliveryCheck.fee : undefined}
        deliveryRegion={deliveryCheck?.status === 'mainland' ? deliveryCheck.region : undefined}
        pageContext="checkout_details_whatsapp_order"
      />

      <NextSteps deposit={hasDepositLine(cartItems)} />

      <h2 className="m-0 mb-3 text-body font-bold text-ink-900">
        Delivery address <span className="font-normal text-caption text-ink-500">· free delivery to most of the UK</span>
      </h2>

      {serverError && (
        <div className="mb-4 rounded-sm border border-rust-200 bg-rust-50 px-4 py-3 text-caption text-rust-700">
          {serverError}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-4">
        <div>
          {/* htmlFor/id: the label was sitting beside the input rather than
              attached to it, so the one field the whole delivery check hangs
              on announced as an unlabelled text box. */}
          <label htmlFor="postcode" className="mb-2 flex items-center gap-1 font-data text-eyebrow font-bold uppercase tracking-[0.15em] text-ink-500">
             Postcode <span className="text-ember-700">*</span>
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
               <MapPin aria-hidden="true" className="absolute left-3 top-1/2 z-[1] h-3.5 w-3.5 -translate-y-1/2 text-ink-500" />
               <input
                  id="postcode"
                  type="text"
                  name="postcode"
                  autoComplete="postal-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="search"
                  placeholder="e.g. SW1A 1AA"
                  autoCorrect="off"
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    if (!searchingPostcode && !checkingDelivery) void handleFindAddress()
                  }}
                  aria-invalid={Boolean(errors.postcode)}
                  aria-describedby={errors.postcode ? 'postcode-error' : undefined}
                  value={form.postcode}
                  onChange={(e) => setPostcode(e.target.value)}
                  className={`${fieldClass(!!errors.postcode)} uppercase`}
               />
            </div>
            {/* Gone once there is no list to find: the next step is the address box. */}
            {!typeAddress && <button
               type="button"
               onClick={handleFindAddress}
               disabled={searchingPostcode || checkingDelivery || form.postcode.length < 5}
               className="flex cursor-pointer items-center gap-2 rounded-sm border-0 bg-ink-900 px-4 text-caption font-bold text-calico-50 transition-[background-color,opacity] duration-swift ease-out-expo disabled:cursor-not-allowed disabled:opacity-60"
            >
               {searchingPostcode || checkingDelivery ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
               Find address
            </button>}
          </div>
          <p data-address-lookup={typeAddress ? 'none' : undefined} className="m-0 mt-1.5 text-[11px] leading-relaxed text-ink-500">
            {typeAddress ? 'Now type your address below.' : 'We check delivery and find your address. Or type it below.'}
          </p>
          {errors.postcode && <p id="postcode-error" role="alert" className="mt-1 text-caption text-rust-700">{errors.postcode}</p>}
          {checkingDelivery && !errors.postcode && (
            <p className="m-0 mt-2 flex items-center gap-2 text-caption text-ink-500" aria-live="polite">
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> Checking delivery area…
            </p>
          )}
          {confirmed && deliveryCheck?.status === 'mainland' && !errors.postcode && !checkingDelivery && (
            <div
              className="mt-2 grid grid-rows-[1fr] transition-[grid-template-rows] duration-base ease-out-expo"
              aria-live="polite"
            >
              <div className="overflow-hidden rounded-sm border border-sage-300 bg-sage-50 px-3 py-2">
                {/* Run 23: one line. The day picker below already says "any day but Monday". */}
                <p className="m-0 flex items-start gap-2 text-body-sm text-sage-800">
                  <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <span className="font-semibold">
                      {deliveryCheck.fee > 0 ? <>£{deliveryCheck.fee.toFixed(0)} delivery to {confirmed}, added to your total</> : <>FREE delivery to {confirmed}</>}
                    </span>
                    {!hasRoma && <> · {deliveryCheck.window.label}</>}
                  </span>
                </p>
              </div>
            </div>
          )}
          {deliveryCheck?.status === 'unavailable' && !checkingDelivery && (
            <p className="m-0 mt-2 text-caption text-rust-700" aria-live="polite">{deliveryCheck.message}</p>
          )}
          {customQuote && !checkingDelivery && (
            <div className="mt-2 rounded-sm border border-calico-300 bg-calico-100 px-3 py-3" aria-live="polite">
              <p className="m-0 flex items-start gap-2 text-body-sm font-semibold text-ink-900">
                <Truck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember-700" />
                Custom delivery quote needed for {deliveryCheck.postcode}
              </p>
              <p className="m-0 mt-1 text-caption leading-relaxed text-ink-500">
                We take website orders for UK mainland only. For the islands, Northern Ireland and
                anywhere off the mainland, message us on WhatsApp and we&apos;ll give you the details
                and the delivery charge before you order.
              </p>
            </div>
          )}
        </div>

        {addresses.length > 0 && (
          <div className="relative animate-[fadeIn_var(--dur-base)_var(--ease-out-expo)]">
            <button
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className={`flex w-full cursor-pointer items-center justify-between rounded-sm border-[1.5px] border-ember-500 bg-calico-50 px-4 py-3 text-left text-body-sm outline-none ${
                form.shippingAddress ? 'text-ink-900' : 'text-ink-500'
              }`}
            >
              <span className="truncate pr-3">
                {form.shippingAddress || 'Select your address...'}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 text-ember-700 transition-transform duration-swift ease-out-expo ${
                  dropdownOpen ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute inset-x-0 top-full z-50 mt-2 flex max-h-60 flex-col overflow-y-auto rounded-sm border border-calico-300 bg-calico-50 shadow-e1">
                {addresses.map((addr, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      set('shippingAddress')(addr)
                      setDropdownOpen(false)
                    }}
                    className={`cursor-pointer border-0 border-b border-calico-100 px-4 py-3 text-left text-caption leading-snug transition-colors duration-press ease-out-expo last:border-b-0 ${
                      form.shippingAddress === addr
                        ? 'bg-ember-500/10 font-bold text-ink-900'
                        : 'bg-transparent font-medium text-ink-500'
                    }`}
                  >
                    {addr}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <Field label="Full Address" name="shippingAddress" type="textarea" rows={2} required autoComplete="street-address" value={form.shippingAddress} onChange={set('shippingAddress')} error={errors.shippingAddress} />

        <h2 className="m-0 mt-2 text-body font-bold text-ink-900">Your details</h2>
        <Field label="Full Name" name="customerName" required autoComplete="name" value={form.customerName} onChange={set('customerName')} error={errors.customerName} />
        <Field label="Email Address" type="email" name="customerEmail" required autoComplete="email" hint="For your order confirmation" value={form.customerEmail} onChange={set('customerEmail')} error={errors.customerEmail} />
        <Field label="Mobile Number" type="tel" name="customerPhone" required autoComplete="tel" hint="Our driver calls before delivery" value={form.customerPhone} onChange={set('customerPhone')} error={errors.customerPhone} />


        <DeliveryDateField
          value={form.preferredDeliveryDate}
          onChange={set('preferredDeliveryDate')}
          choosing={choosingDate}
          onChoosing={open => {
            setChoosingDate(open)
            if (errors.preferredDeliveryDate) setErrors(e => { const n = { ...e }; delete n.preferredDeliveryDate; return n })
          }}
          error={errors.preferredDeliveryDate}
          far={distanceFee > 0}
        />

        <details className="rounded-sm border border-calico-300 bg-calico-50">
          <summary className="cursor-pointer list-none px-4 py-3 text-body-sm font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center justify-between gap-3">
              <span>Add delivery instructions</span>
              <span className="font-data text-caption font-semibold uppercase tracking-wider text-ink-500">Optional</span>
            </span>
          </summary>
          <div className="border-t border-calico-200 px-4 py-3">
            <Field label="Special Instructions" name="specialInstructions" required={false} type="textarea" value={form.specialInstructions} onChange={set('specialInstructions')} />
          </div>
        </details>

        {/* Run 23: the optional reminder choices sit after the address and
            details, out of the first screen. Still optional and unticked. */}
        <CheckoutRecoveryOptIn
          email={form.customerEmail}
          phone={form.customerPhone}
          basket={toOfferItems(cartItems)}
        />

      </div>

      {offer?.valid && offerDiscount > 0 ? (
        <p className="m-0 mb-4 flex items-center gap-2 rounded-sm border border-sage-300 bg-sage-50 px-3 py-2 text-caption text-sage-800">
          <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span><strong className="font-semibold">£{offerDiscount.toFixed(0)} offer applied</strong>
          {/* The deadline is real: once it passes, the discount is not given. */}
          <OfferEndsIn className="font-normal" /></span>
        </p>
      ) : (
        <OfferCode
          value={offerCodeInput}
          onChange={setOfferCodeInput}
          quote={offer}
          pending={offerPending}
          error={offerError}
          onApply={onApplyOffer}
        />
      )}

      <details
        open={deliveryOptionsOpen}
        onToggle={event => setDeliveryOptionsOpen(event.currentTarget.open)}
        className="mb-4 rounded-sm border border-calico-300 bg-calico-50"
      >
        <summary className="cursor-pointer list-none px-4 py-3 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center justify-between gap-3">
            <span>
              <span className="block text-body-sm font-bold text-ink-900">Need assembly, upstairs delivery or old-sofa removal?</span>
              <span className="mt-1 block text-caption leading-relaxed text-ink-500">Ground-floor delivery is already included - free to most of the UK.</span>
            </span>
            <span className="shrink-0 font-data text-caption font-semibold uppercase tracking-wider text-ink-500">Optional</span>
          </span>
        </summary>
        <div className="border-t border-calico-200 px-4 py-4">
          <div className="mb-1 font-data text-eyebrow font-bold uppercase tracking-[0.2em] text-ember-700">
            Delivery Options
          </div>
          <p className="mb-3 text-caption leading-relaxed text-ink-500">
            Add anything else you need — your current online subtotal updates as you go.
          </p>

          <div className="flex flex-col gap-2">
          <ExtraOption
            checked={extras.floor > 0}
            onToggle={on => setExtras({ ...extras, floor: on ? 1 : 0, hasLift: on ? extras.hasLift : false })}
            title="Upstairs delivery"
            note={`${gbpFigure(shop.upstairsFirstFloor)} to the first floor or any floor with a lift, ${gbpFigure(shop.upstairsPerExtraFloor)} per extra floor without one.`}
            price={extras.floor > 0 ? deliveryBreakdown(extras, shop).lines.find(l => l.key === 'upstairs')?.amount ?? 0 : shop.upstairsFirstFloor}
            priceIsFrom={extras.floor === 0}
          >
            <div className="flex flex-wrap items-center gap-3 pt-3">
              <div className="flex items-center gap-2">
                <span className="text-caption font-semibold text-ink-500">Floor</span>
                <div className="flex items-center overflow-hidden rounded-sm border border-calico-300 bg-calico-50">
                  <button type="button" aria-label="Fewer floors"
                    onClick={() => setExtras({ ...extras, floor: Math.max(1, extras.floor - 1) })}
                    className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-700 hover:bg-calico-200">
                    <Minus aria-hidden="true" className="h-3 w-3" />
                  </button>
                  <span className="min-w-[30px] text-center text-body-sm font-bold text-ink-900">{extras.floor}</span>
                  <button type="button" aria-label="More floors"
                    onClick={() => setExtras({ ...extras, floor: Math.min(shop.maxFloor, extras.floor + 1) })}
                    className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-700 hover:bg-calico-200">
                    <Plus aria-hidden="true" className="h-3 w-3" />
                  </button>
                </div>
                <span className="text-caption text-ink-500">{floorName(extras.floor)}</span>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-caption text-ink-500">
                <input
                  type="checkbox"
                  checked={extras.hasLift}
                  onChange={e => setExtras({ ...extras, hasLift: e.target.checked })}
                  className="h-4 w-4 cursor-pointer accent-ember-500"
                />
                There&apos;s a lift
              </label>
            </div>
          </ExtraOption>

          <ExtraOption
            checked={extras.assembly}
            onToggle={on => setExtras({ ...extras, assembly: on })}
            title="Assembly"
            note="Our team assembles the sofa in the room for you."
            price={shop.assemblyFee}
          />

          <ExtraOption
            checked={extras.sofaRemoval}
            onToggle={on => setExtras({ ...extras, sofaRemoval: on })}
            title="Old sofa removal"
            note={`We take your old sofa away for ${sofaRemovalPriceSentence(shop)}. Count every seat we're collecting — a 3-seater and a 2-seater together is 5. For unusually large items the team will confirm before delivery.`}
            price={extras.sofaRemoval ? sofaRemovalFee(extras.sofaRemovalSeats, shop) : shop.removalBaseFee}
            priceUnit={extras.sofaRemoval ? undefined : `up to ${shop.removalIncludedSeats} seats`}
          >
            <div className="flex flex-wrap items-center gap-3 pt-3">
              <div className="flex items-center gap-2">
                <span className="text-caption font-semibold text-ink-500">Seats</span>
                <div className="flex items-center overflow-hidden rounded-sm border border-calico-300 bg-calico-50">
                  <button type="button" aria-label="Fewer seats"
                    onClick={() => setExtras({ ...extras, sofaRemovalSeats: Math.max(shop.removalMinSeats, extras.sofaRemovalSeats - 1) })}
                    className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-700 hover:bg-calico-200">
                    <Minus aria-hidden="true" className="h-3 w-3" />
                  </button>
                  <span className="min-w-[30px] text-center text-body-sm font-bold text-ink-900">{extras.sofaRemovalSeats}</span>
                  <button type="button" aria-label="More seats"
                    onClick={() => setExtras({ ...extras, sofaRemovalSeats: Math.min(shop.removalMaxSeats, extras.sofaRemovalSeats + 1) })}
                    className="flex h-11 w-11 items-center justify-center rounded-sm text-ink-700 hover:bg-calico-200">
                    <Plus aria-hidden="true" className="h-3 w-3" />
                  </button>
                </div>
                <span className="text-caption text-ink-500">
                  {extras.sofaRemovalSeats <= shop.removalIncludedSeats
                    ? `${gbpFigure(shop.removalBaseFee)} up to ${shop.removalIncludedSeats} seats`
                    : `${gbpFigure(shop.removalBaseFee)} + ${extras.sofaRemovalSeats - shop.removalIncludedSeats} × ${gbpFigure(shop.removalPerSeat)}`}
                </span>
              </div>
            </div>
          </ExtraOption>
        </div>

          <p className="mt-3 text-caption leading-relaxed text-ink-500">
            {DELIVERY_AREA_NOTE}
          </p>
        </div>
      </details>

      {/* Run 11: "How you pay" in one block (it was a heading, a paragraph, two
          cards and a total box). Every fact is kept: nothing taken now, cash or
          bank transfer at the door, mainland only, no cards, and the total. */}
      <div className="mb-4 rounded-sm border border-calico-300 bg-calico-50 px-4 py-3">
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-caption leading-relaxed text-ink-700">
          <strong className="text-body-sm font-bold text-ink-900">How you pay:</strong>
          <span className="inline-flex items-center gap-1"><Wallet aria-hidden="true" className="h-3.5 w-3.5 text-ember-700" />cash</span>
          or
          <span className="inline-flex items-center gap-1"><Landmark aria-hidden="true" className="h-3.5 w-3.5 text-ember-700" />bank transfer</span>
          to the driver, once it&apos;s in your room.
        </p>
        <p className="m-0 mt-0.5 text-caption text-ink-500">Nothing now, no cards. UK mainland; elsewhere we agree it on WhatsApp.</p>
        <p className="m-0 mt-2 border-t border-calico-200 pt-2 text-caption leading-relaxed text-ink-500">
          {customQuote ? (
            <>
              Current online subtotal <strong className="font-data tnum text-ink-900">£{grandTotal.toFixed(2)}</strong>.
              {' '}Your product offer stays applied; the delivery charge is confirmed separately.
            </>
          ) : (
            <>
              Due on delivery <strong className="font-data tnum text-ink-900">£{grandTotal.toFixed(2)}</strong>
              {offerDiscount > 0 ? (
                <span>
                  {' '}(£{totalAmount.toFixed(2)} − £{offerDiscount.toFixed(2)} offer{extrasTotal > 0 ? ` + £${extrasTotal.toFixed(2)} extras` : ''}{distanceFee > 0 ? ` + £${distanceFee.toFixed(2)} delivery` : ''})
                </span>
              ) : extrasTotal > 0 || distanceFee > 0 ? (
                <span> (£{totalAmount.toFixed(2)}{extrasTotal > 0 ? ` + £${extrasTotal.toFixed(2)} extras` : ''}{distanceFee > 0 ? ` + £${distanceFee.toFixed(2)} delivery` : ''})</span>
              ) : null}
            </>
          )}
        </p>
      </div>

      {madeToOrder && (
        <div className="mb-4 rounded-sm border border-indigo-300 bg-indigo-50 px-4 py-3">
          <p className="m-0 flex items-center gap-2 text-body-sm font-semibold text-indigo-700">
            <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
            We&apos;ll call you to confirm this one
          </p>
          <p className="m-0 mt-2 text-caption leading-relaxed text-ink-500">
            Your sofa is built to order in the fabric you chose, so one of our team will ring
            you to go through the details before anything is made.{' '}
            {hasDepositLine(cartItems)
              ? 'Your fabric is one we order in for you, so we take a small deposit on that call; it comes off the price, and the rest is paid on delivery.'
              : 'Nothing is charged in the meantime — you still pay on delivery.'}
          </p>
          <p className="m-0 mt-3 flex gap-2 border-t border-indigo-300 pt-3 text-caption leading-relaxed text-ink-500">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember-700" />
            <span>{CANCELLATION.warning}</span>
          </p>
        </div>
      )}

      {customQuote ? (
        <div data-delivery-quote="" className="rounded-md border border-calico-300 bg-calico-100 p-4 sm:p-5">
          <p className="m-0 text-body font-bold text-ink-900">Let&apos;s confirm delivery first</p>
          <p className="m-0 mt-2 text-body-sm leading-relaxed text-ink-500">
            We take website orders for UK mainland only. Message us and we&apos;ll give you the details for your postcode. Your basket, configuration and online product offer stay unchanged; only the delivery charge and availability need confirming.
          </p>
          <a
            href={deliveryQuoteCta.href}
            onClick={deliveryQuoteCta.onClick}
            target="_blank"
            rel="noopener noreferrer"
            className="hover-btn btn-ember sheen metal metal-thin shadow-ember mt-4 flex min-h-14 w-full items-center justify-center gap-3 rounded-pill bg-ember-500 px-5 text-center font-data text-eyebrow font-bold uppercase tracking-[0.08em] text-ink-900 no-underline"
          >
            <MessageCircle aria-hidden="true" className="h-4 w-4 shrink-0" />
            Get a Delivery Quote on WhatsApp
          </a>
          <p className="m-0 mt-3 text-center text-caption leading-relaxed text-ink-500">
            This is a delivery-support handoff, not a new advertising enquiry. No order is placed from this checkout until delivery is agreed.
          </p>
        </div>
      ) : (
        <>
          {/* Laptops press this; phones press the same submit in the pinned bar
              (form={CHECKOUT_FORM_ID}). Not greyed out before the postcode is
              checked: pressing it checks the postcode, or shows what is missing. */}
          <button
            type="submit"
            disabled={pending || offerPending || checkingDelivery}
            className={`hidden h-14 w-full items-center justify-center gap-3 rounded-pill border-0 font-data text-eyebrow font-bold uppercase tracking-[0.1em] transition-[background-color,box-shadow] duration-swift ease-out-expo lg:flex ${
              pending || checkingDelivery
                ? 'cursor-wait bg-ink-500 text-calico-50'
                : 'hover-btn btn-ember sheen metal metal-thin shadow-ember cursor-pointer bg-ember-500 text-ink-900'
            }`}
          >
            {pending
              ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Placing Order…</>
              : checkingDelivery
                ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Checking Delivery…</>
                : <><ShoppingBag aria-hidden="true" className="h-4 w-4" /> Place Order</>
            }
          </button>

          {/* Reg 40 of the Consumer Contracts Regulations wants express
              agreement to an additional charge BEFORE the customer is bound.
              The re-delivery fee used to appear only on the confirmation
              screen, which is after the fact. */}
          <p className="mt-3 text-center text-caption leading-relaxed text-ink-500">
            By placing this order you agree to pay on delivery and to our{' '}
            <Link href="/terms" className="hover-link text-ink-900">terms</Link>, including a £{RE_DELIVERY_FEE} re-delivery
            charge if no one is in for an agreed slot (tell us beforehand and we move the day free).
            We&apos;ll email a confirmation with a tracking link.
          </p>

          <div className="mt-4 hidden lg:block">
            <OrderOnWhatsApp
              variant="link"
              items={cartItems}
              total={Math.max(0, totalAmount - offerDiscount)}
              discounted={offerDiscount > 0}
              postcode={form.postcode}
              extras={extras}
              pageContext="checkout_details_whatsapp_order"
            />
          </div>
        </>
      )}
    </form>
  )
}

/** The basket checkout was last begun for, this visit, so a refresh is not counted twice. */
const BEGUN_KEY = 'uksofashop_checkout_begun'
function hasBegun(basket: string): boolean {
  try { return window.sessionStorage.getItem(BEGUN_KEY) === basket } catch { return false }
}
function rememberBegun(basket: string) {
  try { window.sessionStorage.setItem(BEGUN_KEY, basket) } catch { /* private mode: counted again at worst */ }
}

/** What happens after the button, before anyone is asked to type. */
function NextSteps({ deposit }: { deposit: boolean }) {
  const steps = [
    ['Tell us where', 'About a minute'],
    ['We message you', 'To confirm it all'],
    ['Pay on delivery', deposit ? 'Less a small deposit' : 'Nothing now'],
  ]
  return (
    <ol aria-label="What happens next" className="m-0 mb-5 grid list-none grid-cols-3 gap-2 p-0">
      {steps.map(([title, note], i) => (
        <li key={title} className={`border-t-2 pt-2 ${i === 0 ? 'border-ember-500' : 'border-calico-300'}`}>
          <span className="block text-caption font-bold leading-snug text-ink-900">{title}</span>
          <span className="block text-[11px] leading-snug text-ink-500">{note}</span>
        </li>
      ))}
    </ol>
  )
}

export default function CheckoutClient() {
  // Run 16: checkout opening is a capture point for the GA4 session.
  useEffect(() => { void googleSessionCapture.attempt('checkout') }, [])
  const [step, setStep] = useState<Step>('cart')
  const [orderId, setOrderId] = useState('')
  const [orderPostcode, setOrderPostcode] = useState('')
  const [orderAmount, setOrderAmount] = useState(0)
  const [orderDeliveryDate, setOrderDeliveryDate] = useState<string | null>(null)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [visible, setVisible] = useState(true)
  const shop = useShopSettings()
  const [extras, setExtras] = useState<DeliveryOptions>({ ...NO_EXTRAS, sofaRemovalSeats: shop.removalDefaultSeats })
  const [form, setForm] = useState<FormState>({
    customerName: '', customerEmail: '', customerPhone: '',
    postcode: '', shippingAddress: '', specialInstructions: '',
    preferredDeliveryDate: '',
  })
  const [deliveryCheck, setDeliveryCheck] = useState<DeliveryCheckResult | null>(null)

  const [offerCodeInput, setOfferCodeInput] = useState('')
  const [appliedPromotionCode, setAppliedPromotionCode] = useState<string | null>(null)
  const [offerQuote, setOfferQuote] = useState<OfferQuote | null>(null)
  const [quotedBasketKey, setQuotedBasketKey] = useState('')
  const [offerPending, setOfferPending] = useState(false)
  const [offerError, setOfferError] = useState('')
  const [busy, setBusy] = useState<'placing' | 'checking' | null>(null)
  // Run 23.1: the postcode check on the basket step, through one controller
  // (utils/cartDeliveryLookup) so the background check and the continue
  // press can never race, and a stale answer is never shown.
  const [cartLookup, setCartLookup] = useState<CartLookupState<DeliveryCheckResult>>({ kind: 'idle' })
  const [cartPostcodeError, setCartPostcodeError] = useState('')
  // After a press: the check could not be made ('unconfirmed'), or the
  // postcode needs a delivery quote first ('quote').
  const [cartIssue, setCartIssue] = useState<'unconfirmed' | 'quote' | null>(null)
  const [cartLookupController] = useState(() => createCartDeliveryLookup<DeliveryCheckResult>({
    check: checkDeliveryPostcode,
    normalise: normalisePostcode,
    isValid: isValidUkPostcode,
    onState: state => {
      setCartLookup(state)
      if (state.kind === 'done') setDeliveryCheck(state.result)
    },
  }))
  const cartChecking = cartLookup.kind === 'checking'
  const phase = useSeasonPhase()
  const seasonLabel = phase === 'new_year' ? 'New Year offer' : phase === 'off' ? 'Online offer' : 'Christmas offer'

  const { cartItems, totalAmount, loaded } = useCart()
  const { active: automaticOfferActive } = useOffer()
  const currentBasketKey = basketOfferKey(cartItems)

  const offerAuthorityActive = Boolean(appliedPromotionCode) || automaticOfferActive
  const effectiveOffer = quotedBasketKey === currentBasketKey && offerAuthorityActive ? offerQuote : null
  const effectiveDiscount = effectiveOffer?.valid ? effectiveOffer.discountAmount : 0

  const applyOffer = async () => {
    const code = offerCodeInput
    if (!code.trim() || cartItems.length === 0) {
      setOfferError('Offer code not recognised.')
      return
    }

    const snapshotKey = currentBasketKey
    setOfferPending(true)
    setOfferError('')
    const res = await quoteOffer(toOfferItems(cartItems), code)
    setOfferPending(false)

    if (res?.error) {
      setOfferError(res.error)
      return
    }
    if (!res.success) {
      setOfferError('Offer code not recognised.')
      return
    }

    if (!res.quote.codeValid) {
      setOfferError(res.quote.message || 'Offer code not recognised.')
      if (res.quote.valid && res.quote.offerSource === 'paid_entitlement') {
        setOfferQuote(res.quote)
        setQuotedBasketKey(snapshotKey)
      }
      return
    }

    if (!res.quote.valid) {
      setOfferError(res.quote.message || 'Offer code not recognised.')
      return
    }

    setAppliedPromotionCode(res.quote.normalizedCode)
    setOfferCodeInput(res.quote.normalizedCode ?? code.trim().toUpperCase())
    setOfferQuote(res.quote)
    setQuotedBasketKey(snapshotKey)
  }

  useEffect(() => {
    if ((!appliedPromotionCode && !automaticOfferActive) || cartItems.length === 0) return

    let cancelled = false
    const snapshotKey = currentBasketKey
    const items = toOfferItems(cartItems)
    void quoteOffer(items, appliedPromotionCode).then(res => {
      if (cancelled) return
      if (res?.success) {
        setOfferQuote(res.quote)
        setQuotedBasketKey(snapshotKey)
      } else if (res?.error) {
        setOfferError(res.error)
      }
    })

    return () => { cancelled = true }
  }, [appliedPromotionCode, automaticOfferActive, cartItems, currentBasketKey])

  const transition = useCallback((nextStep: Step, dir: 'forward' | 'back') => {
    setDirection(dir)
    setVisible(false)
    setTimeout(() => {
      setStep(nextStep)
      setVisible(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 190)
  }, [])

  // Counted once per basket, so going back to look and on again is one start.
  const beginCheckout = useCallback(() => {
    if (cartItems.length === 0 || hasBegun(currentBasketKey)) return
    trackInitiateCheckout(toTrackedItems(cartItems), totalAmount)
    emitGoogleEvent('begin_checkout',googleBasket(toTrackedItems(cartItems).map(i=>({item_id:i.variantId,item_name:i.title,price:i.price,quantity:i.quantity})),effectiveDiscount))
    emitGoogleEvent('checkout_progress',undefined,{surface:'checkout',step:'cart_accepted'})
    rememberBegun(currentBasketKey)
  }, [cartItems, currentBasketKey, effectiveDiscount, totalAmount])
  const goNext = () => {
    beginCheckout()
    // A step of its own in the browser's history: the phone's Back button
    // returns to the basket with the form still filled in, not to the shop.
    window.history.pushState(null, '', DELIVERY_STEP_HREF)
    transition('details', 'forward')
  }
  const goBack = () => {
    window.history.replaceState(null, '', '/checkout')
    transition('cart', 'back')
  }

  // Run 28: "Buy this now" opens the delivery step (utils/checkoutStep). Read
  // before the first paint, so the basket never flashes up on the way.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is outside React, and the server cannot see it
    if (stepFromSearch(window.location.search) === 'details') setStep('details')
  }, [])
  // Once the stored basket is known: an empty one has nothing to deliver, and
  // a full one opened here has begun checkout, counted once per basket.
  const arrivalHandled = useRef(false)
  const offerSettled = !offerAuthorityActive || quotedBasketKey === currentBasketKey
  useEffect(() => {
    if (!loaded || arrivalHandled.current) return
    if (stepFromSearch(window.location.search) !== 'details') { arrivalHandled.current = true; return }
    if (cartItems.length === 0) {
      arrivalHandled.current = true
      window.history.replaceState(null, '', '/checkout')
      // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the stored basket, read after mount
      setStep('cart')
      return
    }
    // The offer is still being priced: wait for it, so the figure reported is
    // the one on screen. Three seconds at most.
    const begin = () => { arrivalHandled.current = true; beginCheckout() }
    if (offerSettled) { begin(); return }
    const timer = window.setTimeout(begin, 3000)
    return () => window.clearTimeout(timer)
  }, [loaded, cartItems.length, offerSettled, beginCheckout])
  // Back and Forward move between the two steps; a finished order stays put.
  const stepNow = useRef<Step>('cart')
  useEffect(() => { stepNow.current = step }, [step])
  useEffect(() => {
    const follow = () => {
      if (window.location.pathname !== '/checkout' || stepNow.current === 'success') return
      const next = stepFromSearch(window.location.search)
      if (next !== stepNow.current) transition(next, next === 'cart' ? 'back' : 'forward')
    }
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [transition])

  // Run 23: one way on from the basket, for the laptop button and the pinned
  // bar. A postcode typed on the basket is checked with the server first (the
  // same check the delivery form makes); a blank one moves on as before.
  const cartPostcode = form.postcode.trim()
  const setCartPostcode = useCallback((value: string) => {
    setForm(f => ({ ...f, postcode: value }))
    setDeliveryCheck(null)
    setCartPostcodeError('')
    setCartIssue(null)
  }, [])
  // The controller follows the postcode while the basket is showing, and
  // checks it once it looks complete. Leaving the basket (or closing the
  // page) makes any answer still on its way irrelevant.
  useEffect(() => {
    if (step !== 'cart') {
      cartLookupController.setPostcode('')
      return
    }
    cartLookupController.setPostcode(form.postcode)
    if (!isValidUkPostcode(form.postcode.trim())) return
    const timer = window.setTimeout(() => { void cartLookupController.check() }, 250)
    return () => window.clearTimeout(timer)
  }, [step, form.postcode, cartLookupController])
  useEffect(() => () => cartLookupController.dispose(), [cartLookupController])
  const leaveCart = () => {
    trackJourney('cart_continue', { surface: 'checkout', step: 'delivery' })
    goNext()
  }
  const continueFromCart = async () => {
    setCartIssue(null)
    if (!cartPostcode) {
      leaveCart()
      return
    }
    if (!isValidUkPostcode(cartPostcode)) {
      setCartPostcodeError('Enter a full UK postcode, like BB1 1AA, or clear it to carry on.')
      document.getElementById('cart-postcode')?.focus()
      return
    }
    cartLookupController.setPostcode(cartPostcode)
    const answer = await cartLookupController.check()
    // The postcode changed while it was being checked: the new one stands.
    if (!answer || answer.kind === 'idle' || answer.kind === 'checking') return
    if (answer.kind === 'failed' || answer.result.status === 'unavailable') {
      setCartIssue('unconfirmed')
      return
    }
    if (answer.result.status === 'invalid') {
      setCartPostcodeError(answer.result.message)
      document.getElementById('cart-postcode')?.focus()
      return
    }
    if (answer.result.status === 'custom_quote') {
      setCartIssue('quote')
      document.getElementById('cart-delivery-answer')?.focus()
      return
    }
    leaveCart()
  }
  const cartContinueLabel = cartChecking ? 'Checking delivery…' : cartPostcode ? 'Check delivery & continue' : 'Continue to delivery'
  const cartAnswer = cartLookup.kind === 'done' && cartLookup.postcode === normalisePostcode(cartPostcode) ? cartLookup.result : null
  const cartDeliveryFee = cartAnswer?.status === 'mainland' ? cartAnswer.fee : 0
  const goSuccess = (id: string, postcode: string, amount: number, preferredDeliveryDate: string | null) => {
    setOrderId(id)
    setOrderPostcode(postcode)
    setOrderAmount(amount)
    setOrderDeliveryDate(preferredDeliveryDate)
    transition('success', 'forward')
  }

  const quoteRequired = deliveryCheck?.status === 'custom_quote'

  return (
    <div className="grad-calico grain-light relative min-h-screen bg-calico-50 pb-16">
      <div data-ground="dark" className="grad-ink relative bg-ink-900">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.5"
          style={{ backgroundImage: 'var(--grad-rule)' }}
        />
        {/* Run 11: the site header above already carries the logo, so this band
            no longer repeats it. It keeps the dark rule of the brand and says
            the two things a buyer checks here, in one slim line. */}
        <div className="mx-auto flex max-w-[60rem] items-center justify-between gap-3 px-4 py-2 text-caption">
          <span className="flex items-center gap-2 font-semibold text-calico-50">
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-ember-300" />
            Secure checkout
          </span>
          {step !== 'success' && (
            <span className="truncate text-calico-300">No card needed · pay on delivery</span>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[60rem] px-4 py-4 sm:py-6">
        <h1 className="sr-only">
          {step === 'cart' ? 'Your cart'
            : step === 'details' ? 'Delivery details'
            : 'Order request received'}
        </h1>

        {step !== 'success' && <Steps current={step} />}

        <div className={`grid gap-4 ${step === 'success' ? 'grid-cols-1' : 'lg:grid-cols-[1fr_340px]'}`}>
          <div
            className={`min-w-0 rounded-md border border-calico-300 bg-calico-50 p-4 shadow-e1 transition-[opacity,transform] duration-base ease-out-expo sm:p-6 ${
              step === 'success' ? 'mx-auto max-w-[520px]' : ''
            } ${
              visible
                ? 'translate-x-0 opacity-100'
                : direction === 'forward' ? 'translate-x-10 opacity-0' : '-translate-x-10 opacity-0'
            }`}
          >
            {step === 'cart' && !loaded && (
              <div aria-hidden="true" className="flex flex-col gap-3">
                <Skeleton className="h-5 w-40 rounded-sm" />
                <Skeleton className="h-[128px] rounded-md" />
                <Skeleton className="h-12 rounded-sm" />
              </div>
            )}
            {step === 'cart' && loaded && (
              <CartStep
                onNext={() => { void continueFromCart() }}
                continueLabel={cartContinueLabel}
                continuing={cartChecking}
                deliveryFee={cartDeliveryFee}
                deliveryState={cartAnswer?.status === 'mainland' ? 'confirmed' : cartAnswer?.status === 'custom_quote' ? 'quote' : 'unknown'}
                deliveryCheck={
                  <CartDeliveryCheck
                    postcode={form.postcode}
                    onPostcode={setCartPostcode}
                    state={cartLookup}
                    issue={cartIssue}
                    onRetry={() => { setCartIssue(null); void cartLookupController.retry() }}
                    onContinueUnchecked={leaveCart}
                    error={cartPostcodeError}
                    hideDates={cartItems.some(item => isRomaProduct(item.title))}
                  />
                }
                discount={effectiveDiscount}
                lineDiscounts={effectiveOffer?.valid ? effectiveOffer.lineDiscounts ?? null : null}
                seasonLabel={seasonLabel}
              />
            )}
            {step === 'details' && (
              <DetailsStep
                onBack={goBack}
                onSuccess={goSuccess}
                extras={extras}
                setExtras={setExtras}
                form={form}
                setForm={setForm}
                offer={effectiveOffer}
                offerCodeInput={offerCodeInput}
                setOfferCodeInput={setOfferCodeInput}
                appliedPromotionCode={appliedPromotionCode}
                offerPending={offerPending || (offerAuthorityActive && quotedBasketKey !== currentBasketKey)}
                offerError={offerError}
                onApplyOffer={applyOffer}
                deliveryCheck={deliveryCheck}
                setDeliveryCheck={setDeliveryCheck}
                onBusyChange={setBusy}
              />
            )}
            {step === 'success' && (
              <>
                {!GOOGLE_GTM_ENABLED && !GOOGLE_GTM_QA_ENABLED && <AdsPurchaseConversion reference={orderId} total={orderAmount} />}
                <SuccessStep orderId={orderId} postcode={orderPostcode} amount={orderAmount} preferredDeliveryDate={orderDeliveryDate} />
              </>
            )}
          </div>

          {step !== 'success' && cartItems.length > 0 && (
            <div className="hidden lg:block">
              <div className="sticky top-20">
                <OrderSummary extras={extras} offer={effectiveOffer} deliveryStatus={deliveryCheck?.status} distance={deliveryCheck?.status === 'mainland' ? deliveryCheck : null} />
              </div>
            </div>
          )}
        </div>

        {step !== 'success' && cartItems.length > 0 && (
          <CheckoutBar
            total={Math.max(0, totalAmount - effectiveDiscount) + deliveryTotal(extras, shop) + (deliveryCheck?.status === 'mainland' ? deliveryCheck.fee : 0)}
            listTotal={totalAmount + deliveryTotal(extras, shop) + (deliveryCheck?.status === 'mainland' ? deliveryCheck.fee : 0)}
            itemCount={cartItems.reduce((n, i) => n + i.quantity, 0)}
            quoteRequired={quoteRequired}
            whatsapp={
              <OrderOnWhatsApp
                variant="disc"
                items={cartItems}
                total={Math.max(0, totalAmount - effectiveDiscount)}
                discounted={effectiveDiscount > 0}
                postcode={step === 'details' ? form.postcode : undefined}
                extras={step === 'details' ? extras : undefined}
                pageContext={step === 'cart' ? 'checkout_cart_bar_whatsapp' : 'checkout_details_bar_whatsapp'}
              />
            }
            action={step === 'cart' ? (
              <button
                type="button"
                disabled={cartChecking}
                onClick={() => { void continueFromCart() }}
                className={BAR_ACTION}
              >
                {cartChecking ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Checking…</> : cartPostcode ? 'Check & continue' : 'Continue'}
                {!cartChecking && <ArrowRight aria-hidden="true" className="h-4 w-4" />}
              </button>
            ) : (
              <button type="submit" form={CHECKOUT_FORM_ID} disabled={busy !== null} className={BAR_ACTION}>
                {busy === 'placing' ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Placing…</>
                  : busy === 'checking' ? <><Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> Checking…</>
                  : 'Place order'}
              </button>
            )}
          >
            <OrderSummary extras={extras} offer={effectiveOffer} deliveryStatus={deliveryCheck?.status} distance={deliveryCheck?.status === 'mainland' ? deliveryCheck : null} />
          </CheckoutBar>
        )}
      </div>
    </div>
  )
}
