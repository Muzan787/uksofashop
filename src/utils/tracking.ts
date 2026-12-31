// src/utils/tracking.ts
//
// Meta Pixel and GA4 e-commerce events.
//
// Every event carries the SAME item identifier that appears as <g:id> in the
// Google Merchant feed (src/app/feeds/google-merchant.xml/route.ts): the
// product_variants row id. That match is what makes dynamic product ads work -
// Meta and Google join a pixel event to a catalogue item by id, and if the ids
// disagree the event counts as traffic but can never retarget the specific
// sofa someone looked at.
//
// Both destinations are loaded only after cookie consent (see
// components/UI/TrackingScripts.tsx), so neither global is there when a page
// first mounts. GA events sent in that window are simply dropped - gtag is
// installed by the head snippet, so the gap is a few milliseconds. The Meta
// gap is seconds, and wide enough to swallow a whole event; see the queue
// below the fbq helper for what happens instead.
//
// EVERY META EVENT HERE IS SENT TWICE - once by the Pixel, once by the
// server, through /api/meta/event. The two carry the same event_id and Meta
// keeps whichever arrives first. The second copy exists because the first
// one is blockable: a third of visitors run something that refuses
// connect.facebook.net, and that third is not a random sample of the people
// buying sofas. GA4 needs no equivalent - Consent Mode already sends
// cookieless pings for the visitors it cannot measure directly.

import { META_PIXEL_ID, META_PIXEL_READY_EVENT } from '@/utils/consentMode'
import { CONSENT_CHANGED_EVENT, CONSENT_GRANTED_EVENT, getConsent } from '@/utils/consent'
import { mirrorJourneyAction } from '@/utils/journey'
import { normaliseUkMobile } from '@/utils/phone'
import { isAdTrackingEnabled, isBrowserTrackingEnabled } from '@/utils/trackingEnv'
import { GOOGLE_DATALAYER_ENABLED, emitGoogleEvent, googleNavigationId, type GoogleCommerce, type GoogleEvent } from './googleMeasurement'

const CURRENCY = 'GBP'

/** The 4th argument is Meta's options bag, where the dedup event id goes. */
type FbqOptions = { eventID: string } | undefined

type FbqArgs =
  | ['track', string, Record<string, unknown>?, FbqOptions?]
  | ['trackCustom', string, Record<string, unknown>?, FbqOptions?]
  | ['init', string, AdvancedMatching?]

// `dataLayer` is already declared on Window by the GA typings, so this only
// adds the two globals the tag scripts install.
interface TagWindow extends Window {
  fbq?: (...args: unknown[]) => void
  gtag?: (...args: unknown[]) => void
}

/**
 * Meta's advanced matching keys, as fbq('init') takes them.
 *
 * Plain text, not digests: fbevents.js normalises and SHA-256s these in the
 * browser before anything leaves the page, and hashing them ourselves first
 * would only produce a hash of a hash that matches nobody. The server side
 * is the opposite - utils/metaCapi.ts must hash, because it is the thing
 * making the request.
 */
interface AdvancedMatching {
  em?: string
  ph?: string
  fn?: string
  ln?: string
  zp?: string
  country?: string
}

/** Whatever the page has learned about who this visitor is. */
interface MetaIdentity {
  email?: string | null
  /** Any UK format. Normalised to 447… before it is sent. */
  phone?: string | null
  /** As typed, in one field. Split into first and last here. */
  name?: string | null
  postcode?: string | null
}

/**
 * Held in memory for the life of the tab, and nowhere else.
 *
 * Deliberately not sessionStorage. This is a customer name, email, mobile and
 * postcode - persisting it would leave it on a shared or family device after
 * the tab is closed, to buy nothing except matching on a visit that has
 * already ended.
 */
let identity: MetaIdentity | null = null

/**
 * Events fired before the Pixel existed, waiting for it.
 *
 * The Pixel is gated on consent, and consent is read in an effect - so the
 * snippet is injected a render AFTER the page mounts, and fbevents.js only
 * starts loading a second or two after the load event. A product page reports
 * ViewContent from its own mount effect, which is always earlier than that, so
 * before this queue existed EVERY product view was dropped: the helper found
 * no window.fbq and returned. AddToCart and InitiateCheckout survived only
 * because a person cannot click that fast.
 *
 * WHY THIS IS NOT A CONSENT HOLE. Nothing here is ever sent unless the Pixel
 * loads, and the Pixel only loads once consent is granted. A visitor who
 * declines leaves the queue sitting in memory until the page is closed.
 *
 * BOUNDED, on purpose. If the banner is answered ten minutes into a visit, the
 * Pixel mounts on whatever page they are on now and reports a PageView for it;
 * replaying a ViewContent from four pages ago as though it had just happened
 * would be a false report, not a recovered one. So the queue drops anything
 * older than the bridge it exists to cover, and caps its own length rather
 * than growing without limit on a long single-page session.
 */
const pending: { args: FbqArgs; at: number }[] = []
const PENDING_TTL_MS = 30_000
const PENDING_MAX = 20

/** Safe call into the Meta Pixel. Held, not lost, while it is still loading. */
function fbq(...args: FbqArgs): void {
  if (typeof window === 'undefined') return
  // Production hostname gate (utils/trackingEnv.ts). A non-production host
  // never has window.fbq defined either (TrackingScripts.tsx does not mount
  // the Pixel there), so this would already queue harmlessly - but checking
  // here means it never even queues, and never fires retroactively if the
  // Pixel were ever mounted for some other reason. Also off on a staff
  // device, a test-link visit, and in Test and Dry run (admin upgrade N2, N6).
  if (!isAdTrackingEnabled()) return
  const w = window as TagWindow

  if (typeof w.fbq !== 'function') {
    if (pending.length < PENDING_MAX) pending.push({ args, at: Date.now() })
    return
  }

  w.fbq(...args)
}

/**
 * Send whatever was held, once the Pixel says it is ready.
 *
 * The listener is registered on import rather than from a component: this
 * module is what owns the queue, and a component that happened to unmount
 * would otherwise take the flush with it.
 */
if (typeof window !== 'undefined') {
  window.addEventListener(META_PIXEL_READY_EVENT, () => {
    const w = window as TagWindow
    if (typeof w.fbq !== 'function') return

    // Before the queue, not after: an event that carries who it belongs to
    // is worth more than the same event sent a millisecond earlier.
    applyAdvancedMatching()

    const cutoff = Date.now() - PENDING_TTL_MS
    const queued = pending.splice(0, pending.length)
    for (const item of queued) {
      if (item.at >= cutoff) w.fbq(...item.args)
    }
  })
}

/**
 * Tell the Pixel who this is.
 *
 * Re-running fbq('init') on a pixel that is already initialised is Meta's
 * own documented way to attach advanced matching once it becomes known,
 * rather than a second initialisation - the id is the same, so there is
 * still one pixel. Every event after this call carries the hashed keys, and
 * a match on a hashed email is worth far more than one on a cookie that
 * Safari will delete in seven days.
 *
 * Calls window.fbq directly rather than going through the queue above,
 * because ordering matters here: this has to land before the events it is
 * meant to improve, and the queue is FIFO with those events already in it.
 */
function applyAdvancedMatching(): void {
  if (typeof window === 'undefined' || !identity) return
  const w = window as TagWindow
  if (typeof w.fbq !== 'function') return

  const name = (identity.name ?? '').trim()
  const phone = identity.phone ? normaliseUkMobile(identity.phone) : null

  const matching: AdvancedMatching = { country: 'gb' }
  if (identity.email) matching.em = identity.email.trim().toLowerCase()
  if (phone) matching.ph = phone
  if (name) matching.fn = name.split(/\s+/)[0]
  if (name.includes(' ')) matching.ln = name.split(/\s+/).slice(1).join(' ')
  if (identity.postcode) matching.zp = identity.postcode.replace(/\s+/g, '').toLowerCase()

  w.fbq('init', META_PIXEL_ID, matching)
}

/**
 * Record who the visitor is, for every Meta event from here on.
 *
 * Called from the checkout form once its own validation has passed, which is
 * the first and only point on this site where a visitor tells us who they
 * are without signing in. Signed-in customers are matched server-side
 * instead, from the session - see app/api/meta/event/route.ts - so that the
 * storefront bundle does not have to carry a Supabase client to find out.
 */
export function setMetaIdentity(who: MetaIdentity): void {
  identity = who
  applyAdvancedMatching()
}

/**
 * Safe call into GA4, via gtag directly.
 *
 * NOT @next/third-parties' sendGAEvent: that helper only works if its own
 * <GoogleAnalytics> component rendered, because it returns early on an
 * internal flag that component sets. TrackingScripts loads the Google tag by
 * hand so the Consent Mode v2 defaults are guaranteed to run first, which
 * means that flag is never set and sendGAEvent would silently drop every
 * event.
 *
 * gtag itself is defined by the consent-defaults snippet, which runs
 * beforeInteractive on every page. Events sent while consent is denied are
 * still worth sending: Consent Mode forwards them as cookieless pings, which
 * is what feeds Google's conversion modelling.
 */
function ga(event: string, params: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  if (GOOGLE_DATALAYER_ENABLED) {
    // The committed receipt owns order_placed and its single Ads tag separately.
    if (event === 'conversion' || event === 'order_placed') return
    if (event==='begin_checkout') return // The checkout owner supplies its current offer-adjusted basket.
    if (['view_item','add_to_cart'].includes(event)) {
      const c = params as unknown as GoogleCommerce
      emitGoogleEvent(event as GoogleEvent, c, {}, event === 'view_item'
        ? `view:${googleNavigationId()}:${c.items?.[0]?.item_id}:${c.value}` : undefined)
    } else if (event === 'whatsapp_click' || event === 'phone_click') {
      emitGoogleEvent(event, undefined, {item_id:typeof params.item_id==='string'?params.item_id:undefined})
    }
    return
  }
  if (!isAdTrackingEnabled()) return
  const w = window as TagWindow
  if (typeof w.gtag !== 'function') return
  w.gtag('event', event, params)
}

/**
 * One line of a cart or a product view.
 *
 * `variantId` must be the product_variants row id - the same value the
 * Merchant feed publishes as <g:id>.
 */
export interface TrackedItem {
  /** Product row id when the caller has it (PDP events do; cart-only events may not). */
  productId?: string
  variantId: string
  title: string
  price: number
  quantity: number
}

/**
 * The lines of an event, in the one shape both Meta paths take.
 *
 * Shared rather than written twice because the Pixel copy and the server
 * copy of an event are deduplicated against each other: if the two ever
 * described different baskets, whichever arrived first would win and the
 * other would be discarded unseen - a divergence invisible in Events
 * Manager and wrong in the ad account.
 */
function contentsOf(items: TrackedItem[]) {
  return items.map(i => ({
    id: i.variantId,
    quantity: i.quantity,
    item_price: Number(i.price.toFixed(2)),
  }))
}

/** Meta wants a flat id list plus per-item price/quantity in `contents`. */
function metaPayload(items: TrackedItem[], value?: number) {
  return {
    content_type: 'product',
    content_ids: items.map(i => i.variantId),
    contents: contentsOf(items),
    content_name: items.map(i => i.title).join(', ').slice(0, 200),
    value: Number((value ?? totalOf(items)).toFixed(2)),
    currency: CURRENCY,
  }
}

/** GA4 wants an `items` array with its own field names. */
function gaItems(items: TrackedItem[]) {
  return items.map(i => ({
    item_id: i.variantId,
    item_name: i.title,
    price: Number(i.price.toFixed(2)),
    quantity: i.quantity,
  }))
}

function totalOf(items: TrackedItem[]): number {
  return items.reduce((sum, i) => sum + i.price * i.quantity, 0)
}

// ─── The server copy ───────────────────────────────────────────────────────

/** Events that have a Conversions API twin. See app/api/meta/event. */
type MirroredEvent = 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Contact'

/**
 * A fresh id, shared by the two copies of one event so Meta counts it once.
 *
 * randomUUID needs a secure context, which every page here is; the fallback
 * covers the last browsers that have crypto but not that method. It has to
 * be unique among this account’s events, not unguessable - nothing is
 * authorised by it.
 *
 * globalThis rather than window: this runs before the helpers that check
 * for a browser, so it must not be the thing that throws on a server render.
 */
function newEventId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()

  // The first-party endpoint validates UUIDs so the compatibility fallback
  // must honour the same contract. Older browsers may expose crypto without
  // randomUUID; getRandomValues still gives us a standards-shaped v4 UUID.
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Post one event to our own endpoint, which forwards it to Meta.
 *
 * CONSENT is checked here rather than server-side, because the answer lives
 * in localStorage and the server cannot read it. This is the same trust the
 * Pixel operates on: it is not loaded unless consent is granted, and this is
 * not called unless consent is granted.
 *
 * keepalive, because the two events most worth having - AddToCart and
 * InitiateCheckout - are each followed immediately by a navigation, and a
 * plain fetch is cancelled when the document goes away.
 *
 * Fire and forget, silent on failure. This is a second copy of something the
 * Pixel already has; no customer should ever see a console error or a slower
 * page because an advertising endpoint was unhappy.
 */
/** attribution_actions.action_type values written to the first-party ledger. */
type LedgerAction =
  | 'product_view'
  | 'add_to_cart'
  | 'checkout_start'
  | 'call_click'
  | 'offer_prompt_shown'
  | 'offer_prompt_dismissed'
  | 'offer_code_copied'
  | 'builder_started'
  | 'builder_size_selected'
  | 'builder_design_selected'
  | 'builder_fabric_selected'
  | 'builder_feet_selected'
  | 'builder_piping_selected'
  | 'builder_custom_details_completed'
  | 'builder_summary_viewed'
  | 'builder_add_to_cart'
  | 'builder_whatsapp_click'
  // What a visitor does on a product page between arriving and adding to the
  // cart - the stretch the ledger used to be blind to. None of them carries a
  // form value: a postcode check records the outcome, never the postcode.
  | 'pdp_photo_swiped'
  | 'pdp_zoom_opened'
  | 'pdp_size_selected'
  | 'pdp_style_selected'
  | 'pdp_custom_size_opened'
  | 'pdp_fabric_picker_opened'
  | 'pdp_fabric_viewed'
  | 'pdp_fabric_picker_closed'
  | 'pdp_postcode_checked'
  | 'pdp_details_opened'
  | 'pdp_add_button_seen'
  | 'assistant_opened'

/**
 * Write an operational action independently of advertising consent.
 *
 * These rows contain only first-party visitor/session/arrival cookies, a safe
 * same-site path and product identifiers. They deliberately do not carry Meta
 * cookies, click IDs or customer data. Keeping this request separate from the
 * consent-gated CAPI mirror means declining advertising cookies no longer
 * removes the storefront's own funnel evidence.
 */
function ledger(
  action: LedgerAction,
  actionId: string,
  context: { variantId?: string; productId?: string; metadata?: { step?: string; value?: string } } = {},
): void {
  if (typeof window === 'undefined') return
  if (!isBrowserTrackingEnabled()) return

  try {
    void fetch('/api/attribution/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        action,
        actionId,
        path: window.location.pathname + window.location.search,
        productId: context.productId,
        variantId: context.variantId,
        metadata: context.metadata,
      }),
    }).catch(() => {})
  } catch {
    // Operational telemetry must never interrupt the customer journey.
  }
}

/**
 * Record a non-advertising first-party funnel action.
 *
 * A stable localStorage key can be supplied for step-view events so going back
 * and forth in a multi-step tool does not inflate the funnel. The server
 * upserts on the action UUID as a second idempotency layer.
 */
export function trackOperationalAction(
  action: LedgerAction,
  context: { productId?: string; variantId?: string; metadata?: { step?: string; value?: string } } = {},
  dedupeKey?: string,
): void {
  if (typeof window === 'undefined') return
  mirrorJourneyAction(action, context, dedupeKey)

  let actionId = newEventId()
  if (dedupeKey) {
    try {
      const key = `uksofashop_ledger:${dedupeKey}`
      actionId = localStorage.getItem(key) ?? actionId
      localStorage.setItem(key, actionId)
    } catch {
      // Storage can be unavailable. The event is still useful without dedupe.
    }
  }

  ledger(action, actionId, context)
  // The first render can beat AttributionBoot by a few milliseconds. Reusing
  // the same UUID makes this a retry, never a duplicate.
  window.setTimeout(() => ledger(action, actionId, context), 750)
}

type OfferLedgerAction =
  | 'offer_prompt_shown'
  | 'offer_prompt_dismissed'
  | 'offer_code_copied'

/**
 * Record an explicit offer interaction in the first-party ledger only.
 *
 * The UUID is stored against the entitlement version, so the same visible
 * prompt or interaction cannot inflate counts after a React remount or route
 * navigation. Nothing here calls Pixel/CAPI.
 */
export function trackOfferAction(action: OfferLedgerAction, entitlementVersion: string): void {
  if (typeof window === 'undefined') return
  const key = `uksofashop_offer_event:${action}:${entitlementVersion}`
  let actionId: string
  try {
    actionId = localStorage.getItem(key) ?? newEventId()
    localStorage.setItem(key, actionId)
  } catch {
    actionId = newEventId()
  }
  // On a first-ever landing the prompt can become interactive a fraction
  // before AttributionBoot has installed the session/arrival cookies. The
  // endpoint correctly rejects that orphan, so retry the same UUID once after
  // initialisation. If the first send landed, database idempotency makes the
  // retry a no-op.
  ledger(action, actionId)
  window.setTimeout(() => ledger(action, actionId), 750)
}

/**
 * Server copies waiting for the cookie answer (Run 28), on the Pixel queue's
 * own terms: in memory only, 30 seconds, 20 at most. Without it, a visitor who
 * accepted on the page their ad opened had that first product view from the
 * Pixel but never from the server, so a browser that blocks the Pixel lost it.
 * Same event ID as the Pixel's copy, so Meta still counts one. A "no" empties it.
 */
const waitingCopies: { body: string; at: number }[] = []

function postCopy(body: string): void {
  void fetch('/api/meta/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true, body }).catch(() => {})
}

if (typeof window !== 'undefined') {
  const settle = () => {
    try {
      const answer = getConsent()
      if (answer === null) return
      const held = waitingCopies.splice(0, waitingCopies.length)
      if (answer !== 'granted') return
      for (const copy of held) if (copy.at >= Date.now() - PENDING_TTL_MS) postCopy(copy.body)
    } catch {
      // Storage blocked: nothing is sent.
    }
  }
  window.addEventListener(CONSENT_GRANTED_EVENT, settle)
  window.addEventListener(CONSENT_CHANGED_EVENT, settle)
}

function mirror(
  event: MirroredEvent,
  eventId: string,
  body: {
    value: number
    contents: ReturnType<typeof contentsOf>
  },
): void {
  if (typeof window === 'undefined') return
  // Production hostname gate. Without this, a preview or dev environment
  // would still POST a real Meta CAPI event through our own domain even
  // though window.fbq was never mounted to send the browser copy.
  if (!isBrowserTrackingEnabled()) return

  const name = (identity?.name ?? '').trim()

  try {
    // Inside the try because reading localStorage throws outright in a
    // browser set to block site data, and an advertising copy of an event
    // must never be able to break the page that fired it.
    const answer = getConsent()
    if (answer === 'denied') return

    const copy = JSON.stringify({
      event,
      eventId,
      path: window.location.pathname + window.location.search,
      value: body.value,
      currency: CURRENCY,
      contents: body.contents,
      user: identity
        ? {
            email: identity.email?.trim().toLowerCase() || undefined,
            phone: identity.phone || undefined,
            firstName: name.split(/\s+/)[0] || undefined,
            lastName: name.split(/\s+/).slice(1).join(' ') || undefined,
            postcode: identity.postcode || undefined,
          }
        : undefined,
    })
    if (answer === 'granted') postCopy(copy)
    else if (waitingCopies.length < PENDING_MAX) waitingCopies.push({ body: copy, at: Date.now() })
  } catch {
    // Offline, or refused before it was made. Nothing useful to do here.
  }
}

// ─── Events ──────────────────────────────────────────────────────────────────

/**
 * Someone opened a product page, or switched to a different variant on one.
 *
 * Fires per variant rather than per product: the variant is what the catalogue
 * holds, so this is what builds a retargeting audience for the exact sofa and
 * colour a visitor was looking at.
 */
export function trackViewContent(item: TrackedItem): void {
  const eventId = newEventId()
  const value = Number((item.price * item.quantity).toFixed(2))

  fbq('track', 'ViewContent', metaPayload([item]), { eventID: eventId })
  mirror('ViewContent', eventId, { value, contents: contentsOf([item]) })
  ledger('product_view', eventId, { productId: item.productId, variantId: item.variantId })
  ga('view_item', {
    currency: CURRENCY,
    value,
    items: gaItems([item]),
  })
}

export function trackAddToCart(item: TrackedItem): void {
  const eventId = newEventId()
  const value = Number((item.price * item.quantity).toFixed(2))

  fbq('track', 'AddToCart', metaPayload([item]), { eventID: eventId })
  mirror('AddToCart', eventId, { value, contents: contentsOf([item]) })
  ledger('add_to_cart', eventId, { productId: item.productId, variantId: item.variantId })
  ga('add_to_cart', {
    currency: CURRENCY,
    value,
    items: gaItems([item]),
  })
}

/** Someone moved from the basket into the details form. */
export function trackInitiateCheckout(items: TrackedItem[], value: number): void {
  const eventId = newEventId()

  fbq('track', 'InitiateCheckout', {
    ...metaPayload(items, value),
    num_items: items.reduce((n, i) => n + i.quantity, 0),
  }, { eventID: eventId })
  mirror('InitiateCheckout', eventId, {
    value: Number(value.toFixed(2)),
    contents: contentsOf(items),
  })
  ledger('checkout_start', eventId, { variantId: items[0]?.variantId })
  ga('begin_checkout', {
    currency: CURRENCY,
    value: Number(value.toFixed(2)),
    items: gaItems(items),
  })
}

/**
 * The checkout form was submitted successfully.
 *
 * Deliberately NOT a Purchase. Around a quarter of cash-on-delivery orders are
 * never completed, so counting a submitted form as a sale overstated revenue
 * by roughly a third and trained both ad platforms to find more people who
 * fill in forms rather than more people who pay.
 *
 * Purchase is now reported server-side when the order reaches 'confirmed' -
 * see utils/orderConversions.ts. This event stays as the funnel step, so the
 * placed -> confirmed -> delivered drop-off is still measurable.
 *
 * `total` is the database's figure, not the browser's, and is delivery
 * inclusive.
 */
export function trackOrderPlaced(orderId: string, total: number, items: TrackedItem[] = []): void {
  // trackCustom, not track: OrderPlaced is not one of Meta's standard events
  // and sending it as one would be silently ignored.
  fbq('trackCustom', 'OrderPlaced', {
    ...metaPayload(items, total),
    order_id: orderId,
  })
  ga('order_placed', {
    transaction_id: orderId,
    currency: CURRENCY,
    value: Number(total.toFixed(2)),
    items: gaItems(items),
  })
}

// ─── Contact events (WhatsApp / phone) ──────────────────────────────────────

/** Context describing where a Contact event happened, for reporting only. */
interface ContactContext {
  /** 'whatsapp' or 'phone' - never a monetary event, never given order revenue. */
  channel: 'whatsapp' | 'phone'
  path: string
  productId?: string
  variantId?: string
  /** Present only for WhatsApp clicks that minted a reference. */
  whatsappReference?: string
}

/**
 * Someone clicked a WhatsApp button or a click-to-call phone link.
 *
 * Meta's 'Contact' is a standard event and is used as such (fbq('track', ...),
 * not 'trackCustom') so it benefits from the same optimisation Meta gives its
 * other standard events. GA4 gets two distinct custom events instead of one,
 * because "someone messaged us" and "someone rang us" are different channels
 * a campaign report needs to tell apart.
 *
 * Deliberately carries no `value` and no `contents` - this is an enquiry, not
 * a sale. See utils/orderConversions.ts for where the eventual order, if any,
 * is what actually reports Purchase.
 */
export function trackContactEvent(ctx: ContactContext): void {
  const eventId = newEventId()

  fbq('track', 'Contact', {
    content_category: ctx.channel,
    content_ids: ctx.variantId ? [ctx.variantId] : undefined,
  }, { eventID: eventId })

  // Only a phone click gets its ledger row here. A WhatsApp click already has
  // its own writer (utils/attribution/whatsapp.ts -> whatsapp_enquiries +
  // attribution_actions), with the reference and enquiry linkage this route
  // has no way to attach - writing a second, poorer row here would duplicate
  // it rather than complete it.
  mirror('Contact', eventId, {
    value: 0,
    contents: [],
  })
  if (ctx.channel === 'phone') {
    ledger('call_click', eventId, { productId: ctx.productId, variantId: ctx.variantId })
  }

  ga(ctx.channel === 'whatsapp' ? 'whatsapp_click' : 'phone_click', {
    link_url: ctx.path,
    item_id: ctx.variantId,
  })
}

// ─── Google Ads ──────────────────────────────────────────────────────────────

/**
 * An OPTIONAL, SECONDARY diagnostic conversion action - never Purchase.
 *
 * THE DEFECT THIS REPLACES. This used to be `trackAdsPurchase`, read
 * NEXT_PUBLIC_ADS_PURCHASE_SEND_TO, and fired at raw checkout submission - the
 * moment a cash-on-delivery order is PLACED, before anyone has confirmed
 * anything. Meta's Purchase and GA4's purchase were both moved off that exact
 * trigger for the exact reason documented on trackOrderPlaced above and in
 * utils/orderConversions.ts: roughly a quarter of COD orders never complete,
 * so treating "placed" as "sold" overstates revenue by about a third and
 * trains the optimiser toward people who submit a form rather than people who
 * pay. Google Ads had never been fixed to match - this closes that gap.
 *
 * THE NEW SHAPE. Google Ads has no server-side path on this site the way Meta
 * and GA4 do (see utils/orderConversions.ts), so "confirmed" and "delivered"
 * cannot be reported as a live browser conversion at all - the browser that
 * placed the order is long gone by the time either happens. Those are instead
 * staged in Supabase (google_offline_conversions, written from
 * utils/orderConversions.ts) for a SEPARATE, later offline-conversion or
 * enhanced-conversion import - not implemented by this change; see
 * docs/TRACKING_V2_EXPORT_CONTRACT.md.
 *
 * What remains here is deliberately downgraded to an optional diagnostic: a
 * distinct env var (NEXT_PUBLIC_ADS_ORDER_PLACED_SEND_TO) naming its own
 * conversion action, configured separately in the Ads UI - never the same
 * action as a future Purchase/offline import, and never labelled "Purchase".
 * Absent, this is a no-op, like every optional integration on this site.
 *
 * `reference` and `total` are unchanged: the order's short reference as
 * transaction_id, and the database's own total_amount, GBP unconditionally.
 */
const ADS_ORDER_PLACED_SEND_TO = process.env.NEXT_PUBLIC_ADS_ORDER_PLACED_SEND_TO

export function trackAdsOrderPlaced(reference: string, total: number): void {
  if (!ADS_ORDER_PLACED_SEND_TO) return

  ga('conversion', {
    send_to: ADS_ORDER_PLACED_SEND_TO,
    value: Number(total.toFixed(2)),
    currency: CURRENCY,
    transaction_id: reference,
  })
}
