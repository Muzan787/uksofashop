'use server'

import { after } from 'next/server'
import { createAdminClient } from '@/utils/supabase/admin'
import { ORDER_AD_CONSENT_VERSION } from '@/constants/orderAdConsent'
import { sendOrderConfirmation, sendAdminOrderNotification } from '@/utils/email'
import { deliveryBreakdown, NO_EXTRAS, type DeliveryOptions } from '@/constants/delivery'
import { getShopSettings } from '@/utils/shopSettingsServer'
import { isValidUkMobile, UK_MOBILE_ERROR } from '@/utils/phone'
import { resolveDeliveryPostcode } from '@/utils/postcode'
import { distanceFeeFor } from '@/utils/deliveryFee'
import {
  deliveryWindow, earliestPreferredDeliveryDate, formatPreferredDeliveryDate, latestPreferredDeliveryDate,
  preferredDeliveryDateProblem, type DeliveryWindow,
} from '@/utils/delivery'
import { z } from 'zod'
import { cookies, headers } from 'next/headers'
import { OFFER_ENTITLEMENT_COOKIE } from '@/utils/offers/constants'
import { exclusionReason } from '@/utils/trackingEnv'
import { rateLimit, callerKey } from '@/utils/rateLimit'
import { metaFbcFromTouch } from '@/utils/attribution/fbc'
import {
  WHATSAPP_REFERENCE_COOKIE,
  WHATSAPP_REFERENCE_MAX_AGE_S,
  isValidWhatsAppReference,
} from '@/utils/attribution/whatsapp'
import { isDeterministicCheckoutWhatsAppMatch } from '@/utils/attribution/checkoutLinkage'
import { formatOrderForCopy } from '@/utils/orderText'
import { externalOrigin } from '@/utils/requestOrigin'
import { googleOrderReceipt } from '@/utils/googleServer'
import { GOOGLE_GTM_ENABLED, type GoogleOrderReceipt } from '@/utils/googleMeasurement'
import { createUntypedAdminClient } from '@/utils/supabase/admin'
import type { AdminOrderDisplay } from '@/types/adminOrders'
import type { BuildSnapshot } from '@/types/build'
import { asProductType, fabricAllowed } from '@/utils/productOptions'

/** What the browser is allowed to tell us: what was ordered, never what it costs. */
export interface CartItem {
  variant_id: string
  quantity: number
  /** Made-to-order lines only. The database re-reads the name from this id. */
  fabric_id?: string | null
  /**
   * Lines from /build only: the seats, feet, piping and notes the customer
   * chose. Labels, not prices - nothing in it changes what the line costs,
   * which the database still works out from the variant. It is validated for
   * shape and length here and stored on order_items as the customer wrote it.
   */
  customisation?: BuildSnapshot | null
  /**
   * Beds: the extras and the mattress upgrade, as ids. place_order prices
   * them from the addons table and refuses any the product does not offer.
   */
  addon_ids?: string[] | null
}

const text = (max: number) => z.string().trim().max(max)
const optionalText = (max: number) => text(max).transform(v => v || null).nullish()

const customisationSchema = z.object({
  seats: text(60),
  custom_seats: optionalText(300),
  back: z.enum(['High Back', 'Scattered Back']).nullish(),
  design: text(60),
  feet: z.object({
    code: text(20),
    name: text(60),
    finish: optionalText(40),
    image: text(500).nullish(),
  }).nullish(),
  piping: z.object({
    fabric_id: z.string().uuid(),
    code: text(20),
    name: text(60),
    collection: text(60),
    image: text(500).nullish(),
  }).nullish(),
  notes: z.object({
    dimensions: optionalText(600),
    design: optionalText(600),
    other: optionalText(600),
  }),
})

const checkoutSchema = z.object({
  customerName: z.string().min(2, 'Full name must be at least 2 characters.'),
  customerEmail: z.string().email('Please provide a valid email address.'),
  // A UK mobile specifically: the driver calls before delivery, and the admin
  // WhatsApp link can only be built from a mobile.
  customerPhone: z.string().refine(isValidUkMobile, UK_MOBILE_ERROR),
  postcode: z.string().trim().min(5, 'Please provide a valid UK postcode.').max(12, 'Please provide a valid UK postcode.'),
  shippingAddress: z.string().min(10, 'Please provide a complete shipping address.'),
  specialInstructions: z.string().optional(),
  // The day they would like the sofa, or nothing for "as soon as you can".
  // The same two limits place_order enforces, checked here first so the
  // customer reads a sentence rather than a database exception.
  // The day itself is checked in placeOrder against the days Admin ->
  // Settings allows, which place_order enforces too.
  preferredDeliveryDate: z.string().trim().optional().transform(v => (v ? v : undefined)),
})

const extrasSchema = z.object({
  floor: z.number().int().min(0).max(50),
  hasLift: z.boolean(),
  assembly: z.boolean(),
  sofaRemoval: z.boolean(),
  sofaRemovalSeats: z.number().int().min(1).max(30),
})

const itemsSchema = z.array(z.object({
  variant_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
  fabric_id: z.string().uuid().nullish(),
  customisation: customisationSchema.nullish(),
  addon_ids: z.array(z.string().uuid()).max(20).nullish(),
})).min(1, 'Your cart is empty.')

/**
 * The order read back in the shape the admin panel's copy button works from,
 * rendered to the plain-text block the new-order email carries.
 *
 * The same columns and joins /admin/orders selects, narrowed to the ones
 * formatOrderForCopy actually reads - this runs on every order placed, and
 * `*` on a table that grows columns is how a hot path quietly gets expensive.
 *
 * Returns null on any failure. The block is a convenience bolted onto a
 * notification; losing it must never cost the notification.
 */
async function orderCopyText(orderId: string): Promise<string | null> {
  try {
    const { data, error } = await createAdminClient()
      .from('orders')
      .select(`
        id, created_at, customer_name, customer_email, customer_phone,
        shipping_address, items_subtotal, total_amount, discount_amount,
        promotion_code, fee_upstairs, fee_assembly, fee_sofa_removal,
        fee_distance, delivery_region,
        sofa_removal_seats, preferred_delivery_date, special_instructions,
        order_items (
          id, variant_id, fabric_id, quantity, price_at_time_of_purchase,
          fabric_code, fabric_name, fabric_collection, customisation, custom_title,
          product_variants ( sku, color, products ( title ) )
        )
      `)
      .eq('id', orderId)
      .single()

    if (error || !data) return null
    return formatOrderForCopy(data as unknown as AdminOrderDisplay)
  } catch (err) {
    console.error('Could not build the order copy block', err)
    return null
  }
}

interface PlacedOrder {
  id: string
  /** Run 28: this key was sent before, and this is the order it made. */
  replayed?: boolean
  items_subtotal: number
  discount_amount: number
  discount_tier: string | null
  promotion_code: string | null
  offer_source: string | null
  /** The distance delivery charge place_order added; 0 when free. */
  fee_distance?: number | null
  delivery_region?: string | null
  delivery_total: number
  total_amount: number
}

export type DeliveryCheckResult =
  | { status: 'invalid'; postcode: string; message: string }
  /**
   * fee: the distance delivery charge in pounds, 0 for free (within 250
   * miles of Blackburn). region names the band when there is one. Read from
   * the same table place_order totals with - see utils/deliveryFee.
   * window is when it would arrive as dates: 2-4 days, or 5-7 in a charged
   * area (utils/delivery).
   */
  | { status: 'mainland'; postcode: string; fee: number; region: string | null; window: DeliveryWindow }
  | { status: 'custom_quote'; postcode: string }
  /** The postcode was fine but the delivery charge could not be read. */
  | { status: 'unavailable'; postcode: string; message: string }

/**
 * Client-facing delivery decision. This is presentation only: placeOrder runs
 * the resolver again and never trusts this response back from the browser.
 */
export async function checkDeliveryPostcode(rawPostcode: string): Promise<DeliveryCheckResult> {
  const result = await resolveDeliveryPostcode(rawPostcode)
  if (result.kind === 'invalid') {
    return {
      status: 'invalid',
      postcode: result.postcode,
      message: 'Please enter a valid UK postcode.',
    }
  }
  if (result.kind === 'ambiguous') {
    // resolveDeliveryPostcode normally closes this state itself. Keep the
    // fallback conservative in case a future classifier adds another mixed area.
    return { status: 'custom_quote', postcode: result.postcode }
  }
  if (result.zone !== 'MAINLAND_STANDARD') {
    return { status: 'custom_quote', postcode: result.postcode }
  }
  try {
    const [{ fee, region }, shop] = await Promise.all([distanceFeeFor(result.postcode), getShopSettings()])
    return { status: 'mainland', postcode: result.postcode, fee, region, window: deliveryWindow(undefined, shop, fee > 0) }
  } catch (err) {
    console.error('Delivery fee lookup failed:', err)
    return {
      status: 'unavailable',
      postcode: result.postcode,
      message: 'We could not check delivery for that postcode just now. Please try again in a moment.',
    }
  }
}

/**
 * What the browser gets back.
 *
 * Declared rather than inferred so the success branch is a contract: `total`
 * is always present, and is always the figure `place_order` computed in the
 * database. The checkout screen reports it to Google Ads as the conversion
 * value, so a caller must never be able to fall back to a cart-derived number
 * when it is missing - an optional `total` is what makes that fallback look
 * reasonable at the call site.
 *
 * `orderId` is the short reference, not the row's uuid. The uuid is the access
 * token for /confirm-order/[id] and does not belong in the browser's hands, or
 * in a transaction_id sent to Google.
 */
type PlaceOrderResult =
  | { success?: undefined; error: string }
  | { success: true; error?: undefined; orderId: string; total: number; googleReceipt?: GoogleOrderReceipt | null }

export async function placeOrder(
  formData: FormData,
  cartItems: CartItem[],
  expectedTotal: number,
  extras: DeliveryOptions = NO_EXTRAS,
  promotionCode: string | null = null,
  /** Run 28: the same press of Place order, sent again, carries the same key (utils/submissionKey). */
  submissionKey: string | null = null,
): Promise<PlaceOrderResult> {
  // The Server Action remains a public boundary even though the database RPC
  // is service-role-only in Phase D. Ten attempts per hour from one address is
  // well beyond normal customer behaviour and protects both order/email load.
  const limit = rateLimit(callerKey(await headers(), 'order'), 10, 60 * 60 * 1000)
  if (!limit.ok) {
    return { error: 'Too many orders from this connection. Please call us on 07476 616022 and we will take it over the phone.' }
  }

  const jar = await cookies()
  const entitlementCookie = z.string().uuid().safeParse(jar.get(OFFER_ENTITLEMENT_COOKIE)?.value)

  const validatedData = checkoutSchema.safeParse({
    customerName: formData.get('customerName'),
    customerEmail: formData.get('customerEmail'),
    customerPhone: formData.get('customerPhone'),
    postcode: formData.get('postcode'),
    shippingAddress: formData.get('shippingAddress'),
    specialInstructions: formData.get('specialInstructions'),
    preferredDeliveryDate: formData.get('preferredDeliveryDate') ?? undefined,
  })
  if (!validatedData.success) {
    return { error: validatedData.error.issues[0].message }
  }

  const validatedItems = itemsSchema.safeParse(cartItems)
  if (!validatedItems.success) {
    return { error: validatedItems.error.issues[0].message }
  }

  // A bed is made in Chenille, Plush Soft Velvet or Crushed Velvet only. The
  // page offers nothing else; this stops a hand-made request getting one.
  const fabricLines = validatedItems.data.filter(item => item.fabric_id)
  if (fabricLines.length > 0) {
    const db = createAdminClient()
    const [{ data: variantRows }, { data: fabricRows }] = await Promise.all([
      db.from('product_variants').select('id, products ( product_type )').in('id', fabricLines.map(i => i.variant_id)),
      db.from('fabrics').select('id, fabric_collections ( slug )').in('id', fabricLines.map(i => i.fabric_id!)),
    ])
    const typeOf = new Map(((variantRows ?? []) as unknown as { id: string; products: { product_type: string } | null }[])
      .map(v => [v.id, asProductType(v.products?.product_type)]))
    const rangeOf = new Map(((fabricRows ?? []) as unknown as { id: string; fabric_collections: { slug: string } | null }[])
      .map(f => [f.id, f.fabric_collections?.slug ?? null]))
    if (fabricLines.some(i => !fabricAllowed(typeOf.get(i.variant_id) ?? 'sofa', rangeOf.get(i.fabric_id!)))) {
      return { error: 'One of the fabrics in your basket is not made on that item. Please choose another and try again.' }
    }
  }

  const validatedExtras = extrasSchema.safeParse(extras)
  if (!validatedExtras.success) {
    return { error: 'Those delivery options are not valid. Please review them and try again.' }
  }

  const {
    customerName,
    customerEmail,
    customerPhone,
    postcode,
    shippingAddress,
    specialInstructions,
    preferredDeliveryDate,
  } = validatedData.data
  const opts = validatedExtras.data

  // The figures place_order charges from (Admin -> Settings), checked here
  // first so the customer reads a sentence rather than a database exception.
  const shop = await getShopSettings()
  if (opts.floor > shop.maxFloor || opts.sofaRemovalSeats < shop.removalMinSeats || opts.sofaRemovalSeats > shop.removalMaxSeats) {
    return { error: 'Those delivery options are not valid. Please review them and try again.' }
  }
  // CRITICAL PHASE D AUTHORITY. The browser supplies only the actual postcode.
  // It never supplies mainland=true, a delivery zone or a delivery price. This
  // resolver is run again here even if the client already rendered a decision.
  const deliveryDecision = await resolveDeliveryPostcode(postcode)
  if (deliveryDecision.kind === 'invalid') {
    return { error: 'Please enter a valid UK postcode.' }
  }
  if (
    deliveryDecision.kind === 'ambiguous' ||
    deliveryDecision.zone !== 'MAINLAND_STANDARD'
  ) {
    return {
      error: 'We take website orders for UK mainland only. For this postcode, message us on WhatsApp for a custom delivery quote and the details.',
    }
  }

  // The day asked for, checked once the postcode is known: a charged area
  // (Devon, Cornwall, the Aberdeen area, the north of Scotland) takes 5-7
  // days, so its first day is later. If the charge can't be read here the
  // usual rule is checked, and place_order - which reads the same table -
  // still refuses a day too soon for the area.
  let far = false
  try {
    far = (await distanceFeeFor(deliveryDecision.postcode)).fee > 0
  } catch (err) {
    console.error('Delivery fee lookup failed before ordering:', err)
  }
  if (preferredDeliveryDate !== undefined) {
    const problem = preferredDeliveryDateProblem(preferredDeliveryDate, undefined, shop, far)
    if (problem) return { error: problem }
  }

  // Store exactly one normalized postcode at the end of the address. The
  // public browser is not allowed to smuggle a different trailing postcode into
  // the value used later by order tracking and conversion matching.
  const escapedPostcode = deliveryDecision.postcode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const addressWithoutTrailingPostcode = shippingAddress
    .replace(new RegExp(`[,\\s]*${escapedPostcode.replace(' ', '\\s*')}$`, 'i'), '')
    .trim()
  const authoritativeShippingAddress = `${addressWithoutTrailingPostcode}, ${deliveryDecision.postcode}`

  // Phase D removes execute permission for anon/authenticated on place_order.
  // The service-role client is used only after all public-input validation and
  // the server-authoritative mainland decision above have passed.
  const orderDb = createAdminClient()
  const orderArgs = {
    p_customer_name: customerName,
    p_customer_email: customerEmail,
    p_customer_phone: customerPhone,
    p_shipping_address: authoritativeShippingAddress,
    p_special_instructions: specialInstructions || '',
    // Ids and quantities only. Prices are looked up in the database.
    p_items: validatedItems.data.map(item => ({
      variant_id: item.variant_id,
      quantity: item.quantity,
      // Just the id. The fabric's name and code are snapshotted onto the order
      // by place_order, from the database's own row rather than the browser's.
      fabric_id: item.fabric_id ?? null,
      // The build, where there is one. Validated above and stored as given. It
      // carries no prices, so there is nothing in it for the browser to lie
      // about that the database would believe.
      customisation: item.customisation ?? null,
      // Ids only. line_addons prices them and snapshots their names.
      addon_ids: item.addon_ids ?? [],
    })),
    p_expected_total: expectedTotal,
    p_delivery_floor: opts.floor,
    p_delivery_has_lift: opts.hasLift,
    p_wants_assembly: opts.assembly,
    p_wants_sofa_removal: opts.sofaRemoval,
    // The seat count only means something when removal is wanted; place_order
    // prices it at its own per-seat rate, so this is a quantity not an amount.
    p_sofa_removal_seats: opts.sofaRemoval ? opts.sofaRemovalSeats : null,
    // The code/token are authorisation inputs only. The database decides the
    // tier, discount and final total; the browser never supplies those values.
    p_promotion_code: promotionCode,
    p_offer_entitlement_token: entitlementCookie.success ? entitlementCookie.data : null,
    // Null for "as soon as you can". place_order re-checks the lead against
    // today in the UK - longer in a charged area - and refuses a Monday.
    p_preferred_delivery_date: preferredDeliveryDate ?? null,
  }
  // Run 28: sent with a key, a repeated press returns the order already made.
  // Without the function in the database (a rollback) orders go in as before.
  const key = z.string().uuid().safeParse(submissionKey)
  let placedOnce = key.success
    ? await orderDb.rpc('place_order_once', { p_key: key.data, ...orderArgs })
    : await orderDb.rpc('place_order', orderArgs)
  if (key.success && placedOnce.error?.code === 'PGRST202') placedOnce = await orderDb.rpc('place_order', orderArgs)
  const { data, error: orderError } = placedOnce

  if (orderError || !data) {
    console.error('Supabase Order Error:', orderError)
    const message = orderError?.message ?? ''

    // Run 11 local review build: no order is ever created from this machine.
    if (message.includes('LOCAL_REVIEW')) {
      return { error: 'Local review build: orders are not placed from this copy of the shop. Everything up to this button worked.' }
    }

    if (message.includes('PRICE_MISMATCH')) {
      return { error: 'Prices or your offer have changed since they were checked. Please review your total and try again.' }
    }
    if (message.includes('UNAVAILABLE_ITEMS')) {
      return { error: 'One of the items in your basket is no longer available. Please remove it and try again.' }
    }
    if (message.includes('EMPTY_CART')) {
      return { error: 'Your cart is empty.' }
    }
    if (message.includes('UNAVAILABLE_ADDON')) {
      return { error: 'One of the extras or mattress upgrades on an item in your basket has changed. Please remove that item, add it again and try again.' }
    }
    if (message.includes('UNAVAILABLE_FABRIC')) {
      return { error: 'One of the fabrics in your basket is no longer available. Please choose another and try again.' }
    }
    if (message.includes('DELIVERY_DATE_MONDAY')) {
      return { error: 'We don’t deliver on Mondays. Please choose another day.' }
    }
    if (message.includes('DELIVERY_DATE_TOO_FAR')) {
      return { error: `Please choose a delivery date no later than ${formatPreferredDeliveryDate(latestPreferredDeliveryDate(undefined, shop))}.` }
    }
    if (message.includes('DELIVERY_DATE_TOO_SOON')) {
      // The checks above passed, so the database saw a charged area the fee
      // lookup here did not: name that area's first day.
      return { error: `Please choose a delivery date from ${formatPreferredDeliveryDate(earliestPreferredDeliveryDate(undefined, shop, true))} onwards.` }
    }
    return { error: 'We could not place your order. Please try again, or call us on 07476 616022.' }
  }

  // Totals as the database computed them, not as the browser reported them, so
  // the confirmation email can never disagree with the order record.
  const order = data as unknown as PlacedOrder
  const shortCode = order.id.substring(0, 8).toUpperCase()

  // The first send did everything below (emails, attribution, consent). This
  // one only tells the customer the order they already have.
  if (order.replayed === true) {
    return { success: true, orderId: shortCode, total: Number(order.total_amount),
      ...(GOOGLE_GTM_ENABLED ? {googleReceipt:await googleOrderReceipt(order.id)} : {}) }
  }

  // Run 11: the optional "Let us tell Meta about this order" tick. Recorded
  // only when ticked, for this order only, with the wording version shown and
  // the visit's ad click held in browser memory (never stored on the device).
  if (formData.get('adConsent') === 'yes') {
    const click = parseAdClick(formData.get('adClick'))
    const { error: consentError } = await orderDb.from('order_ad_consent' as never).insert({
      order_id: order.id, granted: true, wording_version: ORDER_AD_CONSENT_VERSION, click,
    } as never)
    if (consentError) console.error(`Could not record the Meta tick for ${shortCode}: ${consentError.message}`)
  }

  // Placed on a staff device, or in a visit through the test ad link (admin
  // upgrade N6, N8, O5): it never counts, so it is marked as a test order -
  // out of Home's figures, and never sent to Meta or staged for Google. It
  // still goes to OrderFlow like every order (decision 7), and staff can
  // unmark it on the order page.
  const exclusion = exclusionReason(name => jar.get(name)?.value)
  if (exclusion) {
    const { error: testError } = await orderDb.from('orders')
      .update({ is_test: true, test_reason: exclusion === 'staff_device' ? 'Placed on a staff device' : 'Placed from the test ad link' })
      .eq('id', order.id)
    if (testError) console.error(`Could not mark ${shortCode} as a test order: ${testError.message}`)
  }
  const breakdown = deliveryBreakdown(opts, shop)
  // The distance charge, as the database settled it, leads the delivery lines
  // in the emails - so "Delivery to Cornwall £80" sits where "FREE" would.
  const distanceFee = Number(order.fee_distance ?? 0)
  if (distanceFee > 0) {
    breakdown.lines.unshift({
      key: 'distance',
      label: `Delivery to ${order.delivery_region ?? 'your area'}`,
      amount: distanceFee,
    })
    breakdown.total += distanceFee
  }

  // Sent after the response goes back to the customer. The order is already
  // committed at this point, so a slow or unreachable mail server delays a
  // notification rather than the confirmation screen - previously these two
  // awaits sat between the customer clicking Place Order and seeing it work.
  after(async () => {
    try {
      // The order as the admin panel's copy button would render it, so the
      // notification can carry the same block and Muaz can forward an order
      // out of his inbox rather than opening the panel to copy it.
      //
      // Read back rather than assembled from the basket that came in: the
      // titles and the prices that matter are the ones the database settled
      // on, and a block that disagrees with the order record is worse than no
      // block. A failed read costs the block and nothing else.
      const copyText = await orderCopyText(order.id)

      await Promise.all([
        sendOrderConfirmation(
          customerEmail, customerName, shortCode, order.id,
          Number(order.total_amount), Number(order.items_subtotal), breakdown,
          Number(order.discount_amount), order.promotion_code,
          preferredDeliveryDate ?? null,
        ),
        sendAdminOrderNotification(
          customerName, customerEmail, customerPhone, shortCode, order.id,
          Number(order.total_amount), Number(order.items_subtotal), breakdown,
          Number(order.discount_amount), order.promotion_code,
          preferredDeliveryDate ?? null,
          copyText,
        ),
      ])
    } catch (err) {
      // The order is safe either way; this only loses the emails.
      console.error(`Failed to send confirmation emails for order ${shortCode}`, err)
    }
  })

  // Advertising identifiers, saved for later.
  //
  // The Purchase conversion is no longer reported here - it fires when the
  // order reaches 'confirmed', minutes later, from the admin panel. By then
  // the customer's browser is gone, so anything that ties the conversion back
  // to the ad click has to be captured now and stored on the order.
  //
  // Only present when the visitor accepted cookies; the tags that write these
  // do not run otherwise.
  const hdrs = await headers()

  // The protocol this request really arrived over, rebuilt from the
  // forwarded headers rather than guessed from an env var, so the cookie
  // flags written below match the ones the browser set.
  const isHttps = (externalOrigin(hdrs) ?? '').startsWith('https:')

  // First-party visitor/session/arrival ids and last-touch click ids/UTMs -
  // all read from cookies written client-side by utils/attribution/ids.ts,
  // never trusted from the browser's form submission. Last-touch, not
  // first-touch: attribution_sessions (20260906100000) keeps both, but the
  // order itself records the touch responsible for the visit that actually
  // converted - see the migration's own note for why.
  let lastTouch: Record<string, string | undefined> = {}
  try {
    const raw = jar.get('uksofashop_lt')?.value
    if (raw) lastTouch = JSON.parse(raw)
  } catch {
    // Malformed cookie. Nothing to recover; the order still places fine.
  }

  const admin = createAdminClient()

  // The session ledger is a server-side fallback for operational context that
  // may not live in the consent-gated last-touch cookie (notably landing page
  // and referrer). Current request cookies remain the first choice.
  const currentVisitorId = jar.get('uksofashop_vid')?.value ?? null
  const currentSessionId = jar.get('uksofashop_sid')?.value ?? null
  const currentArrivalId = jar.get('uksofashop_aid')?.value ?? null

  let sessionEvidence: {
    gclid: string | null
    gbraid: string | null
    wbraid: string | null
    fbclid: string | null
    last_touch_source: string | null
    last_touch_medium: string | null
    last_touch_campaign: string | null
    last_touch_content: string | null
    last_touch_term: string | null
    ga_client_id: string | null
    meta_fbp: string | null
    meta_fbc: string | null
    landing_page: string | null
    referrer: string | null
  } | null = null

  if (currentArrivalId) {
    const { data: evidence, error: evidenceError } = await admin
      .from('attribution_sessions')
      .select('gclid, gbraid, wbraid, fbclid, last_touch_source, last_touch_medium, last_touch_campaign, last_touch_content, last_touch_term, ga_client_id, meta_fbp, meta_fbc, landing_page, referrer')
      .eq('arrival_id', currentArrivalId)
      .maybeSingle()
    if (evidenceError) {
      console.error(`Could not read checkout attribution arrival for order ${shortCode}`, evidenceError)
    } else {
      sessionEvidence = evidence
    }
  }

  let linkedWhatsAppReference: string | null = null

  const retireWhatsAppReferenceCookie = () => {
    try {
      jar.set(WHATSAPP_REFERENCE_COOKIE, '', {
        path: '/',
        maxAge: 0,
        sameSite: 'lax',
        // Matched to the protocol the request actually arrived over, the way
        // persistWhatsAppReference sets it in the browser. This read
        // VERCEL_ENV, which has meant nothing since the site left Vercel —
        // a deletion whose Secure flag disagrees with the original is not
        // guaranteed to land.
        secure: isHttps,
      })
    } catch {
      // Database state is authoritative; cookie cleanup is best-effort hygiene.
    }
  }

  const rawWhatsAppReference = jar.get(WHATSAPP_REFERENCE_COOKIE)?.value
  if (rawWhatsAppReference) {
    if (!isValidWhatsAppReference(rawWhatsAppReference)) {
      retireWhatsAppReferenceCookie()
    } else {
      const candidateReference = rawWhatsAppReference.trim().toUpperCase()
      const { data: enquiry, error: enquiryError } = await admin
        .from('whatsapp_enquiries')
        .select('reference, created_at, visitor_id, product_id, variant_id, converted_order_id')
        .eq('reference', candidateReference)
        .maybeSingle()

      if (enquiryError) {
        console.error(`Could not read WhatsApp enquiry ${candidateReference}`, enquiryError)
      } else if (!enquiry) {
        retireWhatsAppReferenceCookie()
      } else {
        const createdAtMs = Date.parse(enquiry.created_at)
        const ageMs = Date.now() - createdAtMs
        const stale =
          !Number.isFinite(createdAtMs) ||
          ageMs < 0 ||
          ageMs > WHATSAPP_REFERENCE_MAX_AGE_S * 1000
        const wrongVisitor =
          !currentVisitorId ||
          !enquiry.visitor_id ||
          enquiry.visitor_id !== currentVisitorId
        const permanentlyAmbiguousProduct = Boolean(enquiry.product_id && !enquiry.variant_id)

        if (stale || enquiry.converted_order_id || wrongVisitor || permanentlyAmbiguousProduct) {
          retireWhatsAppReferenceCookie()
        } else if (isDeterministicCheckoutWhatsAppMatch({
          visitorId: currentVisitorId,
          cartVariantIds: validatedItems.data.map(item => item.variant_id),
          enquiry,
          maxAgeSeconds: WHATSAPP_REFERENCE_MAX_AGE_S,
        })) {
          const linkedAt = new Date().toISOString()
          const { data: claimed, error: claimError } = await admin
            .from('whatsapp_enquiries')
            .update({ converted_order_id: order.id, converted_at: linkedAt })
            .eq('reference', candidateReference)
            .is('converted_order_id', null)
            .select('reference')

          if (claimError) {
            console.error(`Could not link WhatsApp enquiry ${candidateReference} to order ${shortCode}`, claimError)
          } else if (claimed?.length === 1) {
            linkedWhatsAppReference = candidateReference
          }
        }
      }
    }
  }

  const attribution = {
    ga_client_id:
      jar.get('_ga')?.value ?? sessionEvidence?.ga_client_id ?? null,
    meta_fbp:
      jar.get('_fbp')?.value ?? sessionEvidence?.meta_fbp ?? null,
    meta_fbc:
      jar.get('_fbc')?.value ?? metaFbcFromTouch(lastTouch) ??
      sessionEvidence?.meta_fbc ?? null,
    // Meta requires client_user_agent for website events, and the IP
    // materially improves match quality. They have to be taken from THIS
    // request: at confirmation time the only headers available belong to the
    // admin, and sending those would attribute the sale to their device.
    customer_user_agent: hdrs.get('user-agent'),
    customer_ip:
      hdrs.get('x-forwarded-for')?.split(',')[0].trim() ||
      hdrs.get('x-real-ip') ||
      null,

    visitor_id: currentVisitorId,
    session_id: currentSessionId,
    arrival_id: currentArrivalId,

    gclid: lastTouch.gclid ?? sessionEvidence?.gclid ?? null,
    gbraid: lastTouch.gbraid ?? sessionEvidence?.gbraid ?? null,
    wbraid: lastTouch.wbraid ?? sessionEvidence?.wbraid ?? null,
    fbclid: lastTouch.fbclid ?? sessionEvidence?.fbclid ?? null,

    utm_source:
      lastTouch.source ?? sessionEvidence?.last_touch_source ?? null,
    utm_medium:
      lastTouch.medium ?? sessionEvidence?.last_touch_medium ?? null,
    utm_campaign:
      lastTouch.campaign ?? sessionEvidence?.last_touch_campaign ?? null,
    utm_content:
      lastTouch.content ?? sessionEvidence?.last_touch_content ?? null,
    utm_term:
      lastTouch.term ?? sessionEvidence?.last_touch_term ?? null,

    landing_page: lastTouch.landingPage ?? sessionEvidence?.landing_page ?? null,
    referrer: lastTouch.referrer ?? sessionEvidence?.referrer ?? null,
    whatsapp_reference: linkedWhatsAppReference,
  }

  const hasAnyAttribution = Object.values(attribution).some(v => v !== null && v !== undefined)

  if (hasAnyAttribution) {
    // This must use service role. The checkout visitor is anonymous and the
    // orders table intentionally permits UPDATE only to authenticated admins;
    // the previous anon update was therefore rejected by RLS on every website
    // order even though place_order itself had succeeded.
    const { error: attrError } = await admin
      .from('orders')
      .update(attribution)
      .eq('id', order.id)

    if (attrError) {
      console.error(`Could not store attribution ids for order ${shortCode}`, attrError)

      // The enquiry was claimed first to prevent two orders racing for it. If
      // the corresponding order update fails, release only our own claim so
      // the database cannot be left saying the enquiry converted to an order
      // that does not carry the same reference.
      if (linkedWhatsAppReference) {
        const { error: rollbackError } = await admin
          .from('whatsapp_enquiries')
          .update({ converted_order_id: null, converted_at: null })
          .eq('reference', linkedWhatsAppReference)
          .eq('converted_order_id', order.id)
        if (rollbackError) {
          console.error(`Could not release WhatsApp claim ${linkedWhatsAppReference}`, rollbackError)
        }
      }
    } else if (linkedWhatsAppReference) {
      retireWhatsAppReferenceCookie()
    }

    const { error: actionError } = await admin.from('attribution_actions').insert({
      visitor_id: attribution.visitor_id,
      session_id: attribution.session_id,
      arrival_id: attribution.arrival_id,
      action_type: 'order_placed',
      order_id: order.id,
      whatsapp_reference: attrError ? null : linkedWhatsAppReference,
    })
    if (actionError) {
      console.error(`Could not write attribution_actions row for order ${shortCode}`, actionError)
    }
  }

  if (GOOGLE_GTM_ENABLED) {
    try {
      const receiptId = z.string().uuid().safeParse(jar.get('ukss_google_consent_receipt')?.value)
      if (receiptId.success && currentVisitorId && currentSessionId) {
        await createUntypedAdminClient().rpc('google_phase2b_attach_consent', {
          p_order_id:order.id,p_receipt_id:receiptId.data,p_visitor_id:currentVisitorId,p_session_id:currentSessionId,
        })
      }
    } catch { /* The committed order must succeed even if Google is unavailable. */ }
  }
  return { success: true, orderId: shortCode, total: Number(order.total_amount),
    ...(GOOGLE_GTM_ENABLED ? {googleReceipt:await googleOrderReceipt(order.id)} : {}) }
}

/** Run 11: the in-memory ad click sent with a ticked order, re-validated here. */
function parseAdClick(raw: FormDataEntryValue | null): Record<string, string | number | null> | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null
  try {
    const v = JSON.parse(raw) as Record<string, unknown>
    const id = (x: unknown) => (typeof x === 'string' && /^[A-Za-z0-9_.\-]{8,512}$/.test(x) ? x : null)
    const click = {
      fbclid: id(v.fbclid), gclid: id(v.gclid), gbraid: id(v.gbraid), wbraid: id(v.wbraid),
      landingPath: typeof v.landingPath === 'string' && v.landingPath.startsWith('/') ? v.landingPath.slice(0, 300) : null,
      capturedAt: typeof v.capturedAt === 'number' && Number.isFinite(v.capturedAt) && v.capturedAt <= Date.now() ? Math.floor(v.capturedAt) : null,
    }
    return click.fbclid || click.gclid || click.gbraid || click.wbraid ? click : null
  } catch {
    return null
  }
}
