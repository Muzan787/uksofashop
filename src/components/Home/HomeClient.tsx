// src/components/Home/HomeClient.tsx

import Hero from './Hero';
import TrustMarquee from './TrustMarquee';
import ProductRail from './ProductRail';
import BestSellers from './BestSellers';
import HomeRecentlyViewed from './HomeRecentlyViewed';
import CategoryBento, { type CategoryTile } from './CategoryBento';
import BuildYourOwn, { type BuildTeaser } from './BuildYourOwn';
import StatsBand from './StatsBand';
import CollectionShowcase, { type HomeCollection } from './CollectionShowcase';
import CraftStory from './CraftStory';
import QuoteStrip from './QuoteStrip';
import ReviewTicker, { type HomeReview } from './ReviewTicker';
import ClosingCta from './ClosingCta';
import SeasonalStrip from '@/components/Season/SeasonalStrip';
import ChristmasShowcase from '@/components/Season/ChristmasShowcase';
import type { SeasonProduct } from '@/utils/seasonProducts';
import { canonicalCategory, canonicalProductPath } from '@/utils/productUrl';
import { sale } from '@/utils/pricing';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Product {
  id: string; title: string; slug: string; base_price: number;
  /** Struck through on the card where it is set. Display only. */
  was_price?: number | null;
  average_rating?: number | null;
  review_count?: number | null;
  gallery_images?: string[] | null;
  product_variants?: { id: string; image_url?: string; color?: string | null; color_hex?: string | null }[];
  /** products.category_id — the designated primary category, when it is set. */
  categories?: { slug: string; name: string } | null;
  product_categories?: { categories?: { slug: string; name: string } }[];
}

interface Props {
  categories: CategoryTile[];
  products: Product[];
  /**
   * The sofa the hero photograph is of, pinned by slug so uploading a new
   * product cannot silently re-point the hero's link and price at it. Null
   * falls back to the first of `products` — see HERO_PRODUCT_SLUG.
   */
  heroProduct?: Product | null;
  collections: HomeCollection[];
  sofaCount: number;
  reviews: HomeReview[];
  buildTeaser: BuildTeaser;
  /** The beds, for their own rail under the builder. Empty hides it. */
  beds?: Product[];
  /** The hero product is in the Made-To-Order collection (Run 9, offer-aware chip). */
  heroMadeToOrder?: boolean;
  /** Made-to-order sofas for the Christmas band; the band shows only 14 Nov to 25 Dec. */
  seasonItems?: SeasonProduct[];
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  THE HOMEPAGE
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Eleven sections, and the order is the argument:
 *
 *    1  Hero            ink      what this is, and the product, lit
 *    2  Trust marquee   ember    the four terms, moving
 *    3  Latest arrivals calico   something to buy, three screens sooner than
 *                                the build this replaces managed
 *    4  Build your own  ink      the sofa that is not in the rail, made
 *    5  Categories      calico   the shape of the range
 *    6  Figures         ink      how big the shop actually is
 *    7  Collections     calico   the whole room at once
 *    8  How it works    indigo   what buying here involves
 *    9  Quote           image    a breath
 *   10  Reviews         calico   other people
 *   11  Closing         ink      the decision
 *
 * The grounds alternate the whole way down — dark, ember, light, dark, light,
 * dark, light, indigo, dark, light, dark. That rhythm is doing real work. The
 * page this replaces ran five light sections in a row through its middle, and
 * the effect was that the entire centre of the homepage read as one long
 * undifferentiated block that people scrolled straight past. Two consecutive
 * light sections are allowed, and they are separated by calico-50 against
 * calico-100; three are not. The builder went in at four rather than lower
 * down for the same reason it exists: the person it is for has just looked at
 * six sofas and not found theirs, and should meet it before deciding the range
 * is the range.
 *
 * Every section owns its own heading, ground, gradient and reveal timing. This
 * file decides nothing except what goes where, which is why it is 120 lines
 * rather than the 280 it used to be — five sections were assembled inline here,
 * each with its own hand-rolled heading treatment.
 */

/**
 * The quote strip's photograph, and the fallback behind the closing panel.
 *
 * Both are superseded the moment the matching slots in src/constants/homeArt.ts
 * are filled in — the closing panel already prefers `closingRoom` over this and
 * falls back to it. They are held here rather than inline in the components so
 * there is one place to swap them.
 */
const QUOTE_IMAGE =
  'https://res.cloudinary.com/dmlna04yk/image/upload/v1782255172/Home-Page-Furniture-Background-Image-3_dxl0qo.avif';

const CLOSING_FALLBACK =
  'https://res.cloudinary.com/dmlna04yk/image/upload/v1782255178/Home-Page-Furniture-Background-Image-4_j5camh.jpg';

/** Maps a homepage product onto the shared card. */
function toCard(product: Product) {
  const variants = product.product_variants ?? [];

  // The canonical category, not whichever row the join returned first.
  //
  // Taking [0] gave a URL that WORKED — the product really is in that category,
  // so the product page served it 200 rather than redirecting — and that is
  // exactly what made it easy to miss. It was a second live URL for a sofa the
  // shop listing already links to under its canonical one, so the same product
  // sat at two addresses, both indexable, each disagreeing with the canonical
  // tag on the page it served. That is the duplicate-URL problem the whole of
  // src/utils/productUrl.ts exists to prevent, and the homepage was quietly
  // reintroducing it.
  //
  // The badge is read off the same category as the link, so the label on the
  // card and the breadcrumb it lands on now say the same word.
  const cat = canonicalCategory(product);

  // The rail offers no variant choice, so the pair is the product's own.
  const priced = sale(product.base_price, product.was_price);

  return {
    id: product.id,
    title: product.title,
    slug: product.slug,
    price: priced.price,
    wasPrice: priced.wasPrice,
    href: canonicalProductPath(product),
    image: variants[0]?.image_url ?? null,
    secondaryImage: variants[1]?.image_url ?? product.gallery_images?.[0] ?? null,
    badge: cat?.name ?? null,
    reviewCount: product.review_count,
    averageRating: product.average_rating,
    // One dot per colour - a bed's ten variants are sizes of the same one.
    swatches: variants
      .filter((v, i) => v.color_hex && variants.findIndex(o => o.color === v.color && o.color_hex === v.color_hex) === i)
      .map((v) => ({ id: v.id, color: v.color ?? null, hex: v.color_hex ?? null, image: v.image_url ?? null })),
  };
}

// ─── Main export ──────────────────────────────────────────────────────────────
export default function HomeClient({ categories, products, heroProduct, collections, sofaCount, reviews, buildTeaser, beds = [], seasonItems = [], heroMadeToOrder = false }: Props) {
  // The pinned sofa where there is one, and otherwise the first card in the
  // rail below. It used to be only the latter, which made the hero's link and
  // price follow whatever was uploaded last while the photograph above them
  // stayed put — see HERO_PRODUCT_SLUG.
  const lead = heroProduct ?? products[0] ?? null;
  const leadPrice = lead ? sale(lead.base_price, lead.was_price) : null;
  // Built the same way the rail builds its hrefs, so the hero and a card for
  // the same sofa can never name different URLs — see the note in toCard.
  const leadHref = lead ? canonicalProductPath(lead) : null;

  return (
    <>
      <div data-journey-section="home_hero">
      <Hero
        image={lead?.product_variants?.[0]?.image_url ?? null}
        productTitle={lead?.title ?? null}
        productHref={leadHref}
        // The lead product is the first card in the rail below — featured
        // first, then newest — so the chip prices the sofa in the photograph.
        fromPrice={leadPrice?.price ?? null}
        wasPrice={leadPrice?.wasPrice ?? null}
        sofaCount={sofaCount}
        madeToOrder={heroMadeToOrder && lead === heroProduct}
        shapes={[
          ...categories.map(c => ({ name: c.name, slug: c.slug, image_url: c.image_url })),
          ...(beds[0] ? [{ name: 'Beds', slug: 'beds', image_url: beds[0].product_variants?.[0]?.image_url ?? null }] : []),
        ]}
      />
      </div>

      <TrustMarquee />

      {/* Seasonal band: renders only between 14 Nov and 25 Dec, and states no price. */}
<div data-journey-section="home_season">
      <SeasonalStrip />
</div>

      {/* Run 11: the real best sellers, ranked by orders (constants/homePicks.ts). */}
<div data-journey-section="home_best_sellers">
      <BestSellers items={products.map(toCard)} />
</div>

      {/* Run 11: returning visitors pick up where they left off. */}
<div data-journey-section="home_recent">
      <HomeRecentlyViewed fill={products.map(toCard)} />
</div>

      {/* Run 28 (journeys, December 2026): of 534 home visits 234 reached the
          best sellers, 116 the builder, 70 the shapes and 55 the reviews. The
          two things most people need next, their shape and other people's
          word, now come before the builder and the beds. */}
<div data-journey-section="home_shapes">
      <CategoryBento categories={categories} />
</div>

      {/* Run 11: proof mid-page, where people decide, not only at the end. */}
<div data-journey-section="home_reviews">
      <ReviewTicker reviews={reviews} />
</div>

<div data-journey-section="home_build">
      <BuildYourOwn teaser={buildTeaser} />
</div>

      {/* Beds (2026-10-30). On calico-100, a light section after the dark
          builder. The price is each bed's single
          frame, so the card says "from". */}
      {beds.length > 0 && (
        <div data-journey-section="home_beds">
        <ProductRail
          eyebrow="Now in: beds"
          heading="Beds made the way our sofas are."
          emphasise="Beds"
          standfirst="Five sizes, frame or bed set with a mattress, storage if you want it, in chenille, plush velvet or crushed velvet."
          items={beds.map(b => ({ ...toCard(b), priceFrom: true }))}
          viewAllHref="/shop/beds"
          viewAllLabel="View all beds"
          viewAllNote="And mattresses in every size"
          ground="alt"
        />
        </div>
      )}

      {/* Made for Christmas: three real made-to-order sofas, in season only. */}
<div data-journey-section="home_christmas">
      <ChristmasShowcase items={seasonItems} />
</div>

      <div data-journey-section="home_stats">
      <StatsBand
        sofaCount={sofaCount}
        categoryCount={categories.length}
        collectionCount={collections.length}
        images={[
          products[0]?.product_variants?.[0]?.image_url,
          categories.find(c => c.image_url)?.image_url,
          collections[0]?.images?.[0],
          products[1]?.product_variants?.[0]?.image_url,
        ]}
      />
      </div>

<div data-journey-section="home_collections">
      <CollectionShowcase collections={collections} />
</div>

<div data-journey-section="home_craft">
      <CraftStory />
</div>

<div data-journey-section="home_quote">
      <QuoteStrip image={QUOTE_IMAGE} />
</div>


<div data-journey-section="home_closing">
      <ClosingCta fallbackImage={CLOSING_FALLBACK} />
</div>
    </>
  );
}
