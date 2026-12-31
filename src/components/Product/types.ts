// src/components/Product/types.ts
//
// The shapes the product page and its six sections share. They lived inside
// ProductPageClient when that file was the whole page; they are here now so a
// section can be read, or changed, without opening the orchestrator.

export interface Variant {
  id: string
  color: string | null
  color_hex: string | null
  material: string | null
  image_url: string | null
  price_adjustment: number
  /**
   * What the variant is when it is not a colourway - {size: "4ft6", build:
   * "set"} on a bed. Empty on a sofa. Words for the codes are in
   * utils/productOptions.ts.
   */
  options?: Record<string, string>
}

/** One priced choice on top of a variant - "Gas lift storage", +£110. */
export interface Addon {
  id: string
  slug: string
  name: string
  description: string | null
  price: number
}

/** A set of them. "one" is a radio row with a no-choice option; "many" is ticks. */
export interface AddonGroup {
  id: string
  slug: string
  name: string
  description: string | null
  selection: 'one' | 'many'
  /** Offered only on a variant whose options contain all of these. */
  onlyWhen: Record<string, string>
  addons: Addon[]
}

export interface Review {
  id: string
  customer_name: string
  /** Set where the review is attached to a real order. Drives "Verified buyer". */
  order_id?: string | null
  image_url: string | null
  rating: number
  comment: string
  created_at: string
  status: string
}

export interface Product {
  id: string
  title: string
  slug: string
  description: string | null
  base_price: number
  /**
   * What it used to cost. Display only — it is struck through beside
   * base_price and turned into a rounded percentage, and it is never part of
   * any total. Null on everything not discounted, which is most of the
   * catalogue. See utils/pricing.ts.
   */
  was_price?: number | null
  specifications: Record<string, string> | string | null
  gallery_images?: string[] | null
  product_variants?: Variant[]
  reviews?: Review[]
  /** Drives the "Made in the UK" badge. Only 'uk' shows anything. */
  origin?: string | null
  /** Drives the made-to-order panel and its Consumer Contracts notice. */
  custom_made?: boolean | null
  /** sofa, bed or mattress. Picks the product page. */
  product_type?: string | null
}

export interface SimilarProduct {
  id: string
  title: string
  slug: string
  base_price: number
  /** Display only. Null where the product is not discounted. */
  was_price?: number | null
  image_url: string
}

export interface SizeVariant {
  id: string
  slug: string
  /** Its canonical address, whatever category this page was reached through. */
  href: string
  size_label: string
  subgroup_label?: string | null
  /** Run 11: the size's listed price (its own product), shown on its tile. */
  price?: number
}

/** One slide in the main slider: a photograph, or a clip behind its poster. */
export interface GalleryImage {
  /** The photograph - or, for a clip, its first frame. */
  src: string
  /**
   * What the photograph shows, where that differs from the selected variant -
   * "Navy Blue Plush Velvet". Set on made-to-order frames, where every
   * colourway we have photographed is in the one gallery and the alt text
   * has to name the colour in THIS picture, not the one in the first.
   */
  label?: string
  /**
   * The Cloudinary video URL, where this slide is a studio clip. The slide
   * shows `src` with a play button until it is tapped; nothing of the clip
   * is downloaded before then.
   */
  video?: string
}

/** One clip from the videos table, as the product page receives it. */
export interface ProductVideo {
  id: string
  kind: 'studio' | 'customer' | 'warehouse'
  url: string
  caption: string | null
  width: number | null
  height: number | null
}

/** One colour choice under the gallery. */
export interface Swatch {
  id: string
  color: string
  hex: string | null
  image: string | null
  /** Run 16: what to call it on screen (an RGB triple falls back to the material). */
  label?: string
}

// ─── The made-to-order fabric library ─────────────────────────────────────────
//
// Deliberately not the same shape as Variant. A variant is a photographed,
// priced SKU of one product; a fabric is a choice offered across every
// made-to-order frame. The swatch row on the product page shows the variants
// (picking one changes the photograph); the dialog behind it shows the whole
// library (picking one sets what gets built, and the gallery honestly goes on
// showing the fabric it was actually shot in).

export interface Fabric {
  id: string
  /** The supplier's code — CH01, PL08. What goes on the purchase order. */
  code: string
  /** Ours, not theirs. "Turquoise", not "PL08 Plush Soft Velvet Torqouise". */
  name: string
  /** Approximate. A placeholder tile while the photograph loads, never a claim. */
  hex: string | null
  image: string | null
  /** False where we cannot post a sample of it. */
  swatchable: boolean
  /** Denormalised for the chosen-fabric line, which has no collection to hand. */
  collectionName: string
}

export interface FabricCollection {
  id: string
  slug: string
  name: string
  /** One line on how the cloth behaves. The long version is /fabrics. */
  description: string | null
  fabrics: Fabric[]
}
