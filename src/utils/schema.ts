// src/utils/schema.ts
//
// Structured data builders. Kept in one place so the shipping and returns
// details in a Product Offer can't drift from what the site actually promises -
// Google cross-checks this markup against Merchant Centre, and a mismatch gets
// items disapproved rather than ignored.
//
// Sources of truth these mirror:
//   delivery  -> src/constants/delivery.ts and /delivery-returns
//   returns   -> 14 days statutory, customer pays return carriage
//   made-to-order -> exempt from the 14-day right (Consumer Contracts Regs)

// Imported and re-exported so existing `import { SITE_URL } from
// '@/utils/schema'` call sites keep working, while the definition lives in one
// place. A bare `export { X } from` would not give this file a local binding,
// and everything below uses SITE_URL directly.
import { SITE_URL } from '@/constants/site'
export { SITE_URL }

import {
  PHONE_E164,
  SUPPORT_EMAIL,
  ADDRESS,
  OPENING_HOURS,
  SOCIAL_SAME_AS,
} from '@/constants/contact'

export const ORGANISATION_NAME = 'UK Sofa Shop'

/** The one PostalAddress, shared by the Organization and the FurnitureStore. */
function postalAddress() {
  return {
    '@type': 'PostalAddress',
    streetAddress: ADDRESS.street,
    addressLocality: ADDRESS.locality,
    // The county. Local results weight it, and it was simply absent.
    addressRegion: ADDRESS.region,
    postalCode: ADDRESS.postcode,
    addressCountry: ADDRESS.country,
  }
}

/** Serialise for dangerouslySetInnerHTML without letting a "<" break out. */
export function jsonLd(schema: object): string {
  return JSON.stringify(schema).replace(/</g, '\\u003c')
}

function abs(path: string): string {
  return path.startsWith('http') ? path : `${SITE_URL}${path}`
}

// ─── Breadcrumbs ─────────────────────────────────────────────────────────────

export interface Crumb { name: string; path: string }

export function breadcrumbSchema(crumbs: Crumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: abs(c.path),
    })),
  }
}

// ─── A page that lists products ──────────────────────────────────────────────

/** The products on a listing page, in the order they are shown. Each entry is
 *  the product's own canonical address, which carries its own Product data. */
export function itemListSchema(items: Crumb[], offset = 0) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: items.length,
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: offset + i + 1,
      name: item.name,
      url: abs(item.path),
    })),
  }
}

// ─── Organisation and site search ────────────────────────────────────────────

/**
 * The trader, as opposed to localBusinessSchema() which describes the shop at
 * the Blackburn address.
 *
 * logo and sameAs were both missing, and they are the two properties this node
 * exists to carry. The FurnitureStore node had them all along, but that is not
 * the node Google reads for a knowledge panel or a logo rich result, and it is
 * not the one an answer engine resolves "UK Sofa Shop" against - both of those
 * follow @id to #organization, which is also what every Article, WebPage and
 * Offer on the site points its publisher, author and seller at.
 *
 * So the site had one well-described entity that nothing referenced, and one
 * heavily referenced entity with no logo and no verified profiles attached.
 */
export function organizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: ORGANISATION_NAME,
    url: SITE_URL,
    // Google wants at least 112x112 for the logo rich result; this is 512.
    logo: `${SITE_URL}/icon-512x512.png`,
    image: `${SITE_URL}/og-image.jpg`,
    telephone: PHONE_E164,
    address: postalAddress(),
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: PHONE_E164,
      email: SUPPORT_EMAIL,
      contactType: 'customer service',
      areaServed: 'GB',
      availableLanguage: 'English',
    },
    // Only real, verified profiles. SOCIAL_SAME_AS already filters out the
    // TikTok placeholder - attaching an unverified handle to the business
    // entity is worse than attaching none. The Trustpilot profile was here
    // until 2026-10-31, when Muaz asked for Trustpilot to be gone from the
    // site entirely.
    sameAs: [...SOCIAL_SAME_AS],
  }
}

export function webSiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: SITE_URL,
    name: ORGANISATION_NAME,
    publisher: { '@id': `${SITE_URL}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }
}

// ─── Product ─────────────────────────────────────────────────────────────────

/**
 * Free to most of UK Mainland, ground floor, 2-4 days (5-7 in the charged areas). The paid extras
 * (upstairs, assembly, old sofa removal) are deliberately not modelled here:
 * they're optional services chosen at checkout, not a shipping rate, and
 * putting them in shippingRate would misstate the delivery price.
 */
function shippingDetails() {
  return {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: 0, currency: 'GBP' },
    // KNOWN OVERSTATEMENT, and deliberately left as one. ISO 3166-1 "GB" is
    // the United Kingdom, which includes Northern Ireland - and NI, the Isle
    // of Man, the Channel Islands, the Scottish islands, the Isle of Wight and
    // the Isles of Scilly are all CUSTOM_QUOTE rather than free, per
    // classifyDeliveryPostcode in src/utils/postcode.ts. And since 2026-10-12
    // Devon, Cornwall and the north of Scotland pay £40-£100 by postcode
    // district (delivery_distance_fees) - the same overstatement, wider.
    //
    // schema.org can express the exclusion (a second OfferShippingDetails with
    // doesNotShip and a DefinedRegion of postalCodePrefix values), but whether
    // Google reads postalCodePrefix here is not something this repo can verify,
    // and a shippingDetails block Google rejects loses the valid free-delivery
    // signal along with it. The exclusion therefore belongs in Merchant Centre's
    // own shipping settings, where it is expressible and testable. See the
    // matching note in src/utils/catalog/productFeed.ts.
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'GB' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
      // 2-4 days on most of UK Mainland, 5-7 in the areas that pay a distance
      // charge (Devon, Cornwall, the north of Scotland) - so the range is 2-7. It said 2-4, which is the
      // headline figure rather than the whole promise, and a delivery estimate
      // in a Shopping result that the order then misses is the one kind of
      // inaccuracy Google acts on. PROMISES.delivery.timingLong is the source.
      transitTime: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 7, unitCode: 'DAY' },
    },
  }
}

/**
 * 14 days from delivery, customer arranges and pays return carriage.
 *
 * Made-to-order items are exempt from that right under the Consumer Contracts
 * Regulations because they're built to the customer's own specification, so
 * they're marked as not permitted rather than claiming a window we don't offer.
 * Faulty goods are a separate matter and aren't covered by this property.
 *
 * ON returnFees. This said ReturnShippingFees, which schema.org defines as
 * "there is a shipping cost of X" and which REQUIRES returnShippingFeesAmount
 * alongside it. There is no such figure here - the customer books their own
 * carrier - so the amount was omitted and the pair was incomplete, which is a
 * validation error rather than a silent omission.
 *
 * ReturnFeesCustomerResponsibility is the member that means exactly this:
 * returns must be paid for, and are the responsibility of, the customer. It
 * takes no amount, so the policy is now both complete and true.
 */
function returnPolicy(customMade: boolean) {
  if (customMade) {
    return {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'GB',
      returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
    }
  }
  return {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'GB',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 14,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
  }
}

interface ProductSchemaInput {
  productId?: string
  title: string
  description?: string | null
  canonicalPath: string
  images: string[]
  /** Per-variant final prices. One entry means a single Offer. */
  prices: number[]
  /**
   * products.was_price, where the product is discounted. Declared as a
   * ListPrice above the offer price, which is how Google is told a price is
   * reduced — so the strikethrough on the page and the strikethrough in a
   * Shopping result come from the same column.
   */
  listPrice?: number | null
  skus: string[]
  origin?: string | null
  customMade?: boolean | null
  /**
   * Centimetres, already parsed. The catalogue stores dimensions as free
   * text in specifications.dimensions ("L:198cm H:97cm D:99cm"), so the
   * parsing lives in components/Product/dimensions.ts where the diagram
   * already needed it, and this takes the numbers it produced. Any of the
   * three may be absent: a measurement the record does not give is left out
   * rather than guessed at.
   */
  width?: number
  depth?: number
  height?: number
  /** Distinct fabric names across the variants, e.g. ["Chenille", "Plush Velvet"]. */
  materials?: string[]
  /** Distinct colour names across the variants. */
  colors?: string[]
  reviews: { rating: number; comment?: string | null; customer_name?: string | null; created_at?: string | null }[]
}

export function productSchema(p: ProductSchemaInput) {
  const prices = p.prices.length ? p.prices : [0]
  const low = Math.min(...prices)
  const high = Math.max(...prices)

  // Google reports an Offer without this as a non-critical issue on every
  // product in the report. Nothing here is a timed promotion - the price is
  // what it is until we change it - so a rolling year is the honest answer to
  // "when does this stop being true". It is computed per request rather than
  // at build time, and the product page is dynamic, so it never goes stale.
  const priceValidUntil = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10)

  const offerBase = {
    priceCurrency: 'GBP',
    priceValidUntil,
    // The page 404s for an inactive product and everything is made to order,
    // so anything reachable here is available. Stock counts aren't tracked.
    availability: 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/NewCondition',
    url: abs(p.canonicalPath),
    seller: { '@id': `${SITE_URL}/#organization` },
    // Cash or bank transfer on delivery only. COD is a real member of
    // schema.org's PaymentMethod enumeration, so it is given as the URL rather
    // than as a PaymentMethod node named "Cash on Delivery" - a free-text name
    // is not an enumeration member and nothing resolves it. There is no member
    // for a bank transfer taken at the door (ByBankTransferInAdvance says "in
    // advance", which is the opposite of this shop's terms), so that one stays
    // a named node, which is the correct way to express a method the
    // vocabulary does not cover.
    acceptedPaymentMethod: [
      'https://schema.org/COD',
      { '@type': 'PaymentMethod', name: 'Bank transfer on delivery' },
    ],
    shippingDetails: shippingDetails(),
    hasMerchantReturnPolicy: returnPolicy(!!p.customMade),
  }

  /**
   * The was price, attached to a single Offer only.
   *
   * An AggregateOffer has a range rather than a price, and a lone ListPrice
   * beside lowPrice/highPrice would be a figure a crawler cannot relate to
   * either end of it. So a product whose variants carry different adjustments
   * declares its range and nothing else, and keeps the strikethrough as a
   * visual claim only. In this catalogue almost every product's variants are
   * the same price, so almost every product takes the branch below.
   */
  const listPrice =
    p.listPrice && p.listPrice > low
      ? {
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            priceType: 'https://schema.org/ListPrice',
            price: p.listPrice,
            priceCurrency: 'GBP',
          },
        }
      : {}

  const offers =
    low === high
      ? { '@type': 'Offer', price: low, ...offerBase, ...listPrice }
      : {
          '@type': 'AggregateOffer',
          lowPrice: low,
          highPrice: high,
          offerCount: prices.length,
          ...offerBase,
        }

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    url: abs(p.canonicalPath),
    brand: { '@type': 'Brand', name: ORGANISATION_NAME },
    offers,
  }

  if (p.description) schema.description = p.description
  if (p.images.length) schema.image = p.images.map(abs)
  // A SKU identifies one purchasable item. With several variants sharing this
  // page, claiming one of their SKUs for the whole product would be wrong, so
  // only set it when there is exactly one.
  if (p.skus.length === 1) {
    schema.sku = p.skus[0]
    schema.mpn = p.skus[0]
  }
  if (p.productId) schema.productID = p.productId
  if (p.origin === 'uk') schema.countryOfOrigin = 'GB'

  // Physical size, as three properties rather than a sentence in the
  // description. This is the whole reason the parser exists: "will it fit"
  // is the question this catalogue gets asked most, and a doorway is a number
  // being compared against another number. A crawler cannot do that
  // comparison against "L:198cm H:97cm D:99cm" in prose.
  //
  // CMT is the UN/CEFACT code for centimetre, which is what unitCode wants.
  // A corner sofa also records a second arm length; schema.org has no property
  // for it, so it stays on the diagram and out of here rather than being
  // squeezed into one of these three where it would be wrong.
  const cm = (value: number) => ({
    '@type': 'QuantitativeValue',
    value,
    unitCode: 'CMT',
  })
  if (p.width) schema.width = cm(p.width)
  if (p.depth) schema.depth = cm(p.depth)
  if (p.height) schema.height = cm(p.height)

  // One value where there is one, the array where there are several. Google
  // accepts both, and collapsing a single-fabric product to a bare string
  // reads better in the report than a one-item list.
  const one = (values?: string[]) =>
    !values || values.length === 0 ? undefined : values.length === 1 ? values[0] : values
  const material = one(p.materials)
  const color = one(p.colors)
  if (material) schema.material = material
  if (color) schema.color = color

  // Only where genuine approved reviews exist. Emitting a zero rating - or any
  // rating at all without real reviews behind it - is a manual-action risk.
  if (p.reviews.length > 0) {
    const sum = p.reviews.reduce((t, r) => t + r.rating, 0)
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number((sum / p.reviews.length).toFixed(2)),
      reviewCount: p.reviews.length,
      bestRating: 5,
      worstRating: 1,
    }
    schema.review = p.reviews.map(r => ({
      '@type': 'Review',
      reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
      author: { '@type': 'Person', name: r.customer_name || 'Verified Buyer' },
      ...(r.comment ? { reviewBody: r.comment } : {}),
      ...(r.created_at ? { datePublished: r.created_at.slice(0, 10) } : {}),
    }))
  }

  return schema
}

// ─── Editorial and information pages ────────────────────────────────────────

/**
  * The guide pages carried no page-level markup at all.
  *
  * /fabrics is 4,598 words, /delivery-returns 3,582, /care-guide 2,812 and
  * /size-guide 2,470 - and every one of them shipped with nothing but the
  * site-wide FurnitureStore node from the root layout. No type, no author, no
  * date, and no BreadcrumbList behind a breadcrumb that has been rendered on
  * screen the whole time. The category pages had exactly this problem and it
  * was fixed there; these never got the same treatment.
  *
  * It matters most for the answer engines. A long page with no declared type
  * is a wall of text a crawler has to infer everything about; the same page
  * declared as an Article, authored by a named Organization and dated, is a
  * source something can quote with attribution.
  */
export interface EditorialSchemaInput {
  /**
   * Article for a guide, and the more specific type where schema.org has one:
   * AboutPage, ContactPage, CollectionPage. Anything else, WebPage.
   */
  type?: 'Article' | 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage'
  headline: string
  description?: string
  path: string
  /**
   * ISO date, YYYY-MM-DD. The date the CONTENT last changed, not the date the
   * file was last touched - a typo fix or a refactor is not a revision, and a
   * date that moves every deploy tells a reader nothing except that it is
   * automated. Bump it when you change what the page says.
   */
  updated: string
  /**
   * ISO date the piece first went up. Only meaningful on an Article - a
   * policy page or a contact page was never "published" in the sense Google
   * means, and dating one implies an archive that does not exist.
   */
  published?: string
  /**
   * A representative image, absolute or site-root-relative.
   *
   * Every node this builder produced was imageless, which Google reports on
   * each one of the ten Articles the site publishes - seven Journal pieces plus
   * the fabric, size and care guides. `image` is the property an article
   * result is illustrated from, and without it a piece that ranks is rendered
   * as a line of text beside competitors with a photograph.
   *
   * Defaults to the site card, which is a photographed room rather than a
   * logo, so a page that has no picture of its own still has a usable one.
   */
  image?: string
}

/** The site-wide social card, used when a page names no image of its own. */
const DEFAULT_EDITORIAL_IMAGE = '/og-image.jpg'

export function editorialSchema(e: EditorialSchemaInput) {
  const type = e.type ?? 'Article'

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': type,
    name: e.headline,
    url: abs(e.path),
    dateModified: e.updated,
    // Both point at the single Organization node the homepage declares, rather
    // than restating the name here. Two spellings of the same publisher read
    // as two publishers.
    publisher: { '@id': `${SITE_URL}/#organization` },
    isPartOf: { '@id': `${SITE_URL}/#website` },
    image: abs(e.image ?? DEFAULT_EDITORIAL_IMAGE),
  }

  // headline is the Article-specific property and Google reads it in place of
  // name; author only means something on a creative work. A ContactPage has no
  // author, and giving it one would be claiming somebody wrote the shop's
  // phone number.
  if (type === 'Article') {
    schema.headline = e.headline
    schema.author = { '@id': `${SITE_URL}/#organization` }
    // Falls back to dateModified so an Article is never dated only by its
    // last edit. A piece with a modified date and no published date reads as
    // older than it is, because that is the only date there is to read.
    schema.datePublished = e.published ?? e.updated
  }

  if (e.description) schema.description = e.description

  return schema
}

// ─── Local business (the Blackburn showroom) ────────────────────────────────

/**
 * The physical shop, as opposed to organizationSchema() which describes the
 * trader. Emitted once from the root layout so it appears on every page with
 * a single stable @id - two FurnitureStore nodes with different identifiers
 * read as two different shops.
 *
 * Visits are by appointment, so openingHoursSpecification describes when an
 * appointment can be booked for rather than a walk-in window.
 *
 * No `sameAs`: the site links to no social profiles, and pointing this at a
 * handle we have not verified would attach someone else's account to the
 * business entity. Add real profile URLs here when there are some.
 */
export function localBusinessSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FurnitureStore',
    '@id': `${SITE_URL}/#showroom`,
    name: ORGANISATION_NAME,
    url: `${SITE_URL}/showroom`,
    logo: `${SITE_URL}/icon-512x512.png`,
    image: `${SITE_URL}/og-image.jpg`,
    parentOrganization: { '@id': `${SITE_URL}/#organization` },
    description:
      'Furniture retailer in Blackburn selling sofas and recliners with free delivery to most of the UK and cash on delivery. Showroom visits by appointment.',
    telephone: PHONE_E164,
    email: SUPPORT_EMAIL,
    priceRange: '££-£££',
    currenciesAccepted: 'GBP',
    // Both are taken on delivery. We do not accept cards.
    paymentAccepted: 'Cash, Bank Transfer',
    address: postalAddress(),
    geo: {
      '@type': 'GeoCoordinates',
      // APPROXIMATE - the centroid of the BB6 7LS postcode district, not the
      // unit itself. Replace both values with the exact pin from Google Maps
      // (right-click the building -> the lat/long at the top of the menu).
      latitude: '53.7860',
      longitude: '-2.4060',
    },
    // Not "United Kingdom": that includes Northern Ireland, which is outside
    // the free UK Mainland service this business advertises. The three GB
    // countries describe the standard delivery area.
    //
    // Northern Ireland, the Isle of Man and the Scottish Islands are not
    // refused - they are arranged personally, so they are not part of the
    // advertised standard area. See DELIVERY_AREA_NOTE in constants/delivery.ts.
    areaServed: [
      { '@type': 'Country', name: 'England' },
      { '@type': 'Country', name: 'Scotland' },
      { '@type': 'Country', name: 'Wales' },
    ],
    // Not a walk-in shop: these are the hours an appointment can be booked for.
    publicAccess: false,
    // Built from OPENING_HOURS so the markup and the table rendered on
    // /showroom cannot drift apart.
    openingHoursSpecification: OPENING_HOURS.map(h => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: [...h.days],
      opens: h.opens,
      closes: h.closes,
    })),
    // Only real profiles - see SOCIAL_PROFILES in constants/contact.ts for
    // why a link that doesn't identify this business is worse than an absent
    // one; placeholder entries are already filtered out of SOCIAL_SAME_AS.
    sameAs: [...SOCIAL_SAME_AS],
    makesOffer: {
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        name: 'Cash on Delivery',
        description: 'Pay when your furniture arrives - no upfront payment needed',
      },
    },
  }
}
