// src/app/page.tsx
import type { Metadata } from 'next';
import { unstable_cache } from 'next/cache';
import { createPublicClient } from '@/utils/supabase/public';
import { priceAnchors, summariseCollections } from '@/utils/collections';
import { getFabricLibrary } from '@/utils/fabrics';
import { getBuildTeaser } from '@/utils/buildTeaser';
import HomeClient from '@/components/Home/HomeClient';
import { HOME_PICKS, orderHomePicks } from '@/constants/homePicks';
import { getSeasonProducts } from '@/utils/seasonProducts';
import { HERO_PRODUCT_SLUG } from '@/constants/homeArt';
import { CUSTOMER_REVIEWS } from '@/constants/socialReviews';
import type { HomeReview } from '@/components/Home/ReviewTicker';
import { organizationSchema, webSiteSchema, jsonLd } from '@/utils/schema';

// The title deliberately repeats the layout default rather than using the
// "%s | UK Sofa Shop" template - the homepage should not read "Home | ...".
export const metadata: Metadata = {
  alternates: { canonical: '/' },
};


/**
 * Everything the homepage draws, read in one go and kept for five minutes.
 *
 * WHY. Every homepage request used to run these queries fresh - six of them,
 * one after another, each a round trip to the database - so the first byte
 * took 1.8 seconds on the page 117 ad clicks a month land on, long after the
 * product pages had been made fast. Nothing here depends on who is asking:
 * it is the catalogue, the categories, approved reviews and the fabric
 * count, which is the same page for everyone. So it is read with the
 * cookie-less public client (utils/supabase/public.ts), the reads run in
 * parallel, and the result is shared through unstable_cache the way the
 * navigation already is. Five minutes is how long a product edited in the
 * admin panel can take to reach the front page; the tag lets anything that
 * wants it sooner call revalidateTag('home').
 */
const getHomeData = unstable_cache(
  async () => {
    const supabase = createPublicClient();

    const [
      { data: categories },
      { data: categoryStats },
      { data: featuredProducts },
      { data: groupsData },
      { count: sofaCount },
      { data: reviewRows },
      heroProduct,
      fabricLibrary,
      { data: bedProducts },
      { data: pickedProducts },
    ] = await Promise.all([
      // Categories
      // Shown ones, in the admin's order (by name until one is set).
      supabase.from('categories').select('*').eq('is_active', true).order('sort').order('name').limit(6),

      // Cheapest active product and how many there are, per category. One pass
      // over the active products rather than a query each — the tiles need a
      // price anchor and a count, and neither is worth six round trips.
      supabase.from('products').select('title, base_price, product_categories!inner(category_id)').eq('is_active', true),

      // Featured products: the ones ticked in the admin first, then the
      // dearest - the order every listing now opens in (Muaz, 2026-10-24).
      // The tick stays the first key because it is a decision he has made
      // about those sofas; price decides everything after it.
      // categories!products_category_id_fkey is the designated
      // primary category and the first thing canonicalProductPath looks at, so
      // the card's link has to have it or it silently falls back to the
      // priority order and can name a different URL than the product page's
      // own canonical tag.
      supabase
        .from('products')
        .select('id, title, slug, base_price, was_price, gallery_images, average_rating, review_count, product_variants(id, image_url, color, color_hex, price_adjustment, priority), categories!products_category_id_fkey(slug, name), product_categories(categories(slug, name))')
        .eq('is_active', true)
        .order('is_featured', { ascending: false, nullsFirst: false })
        .order('base_price', { ascending: false })
        .order('created_at', { ascending: false })
        .order('priority', { referencedTable: 'product_variants', ascending: true })
        .limit(6),

      // Collections, with their products for the smart image selection.
      supabase
        .from('variant_groups')
        .select(`
          id,
          name,
          slug,
          products (
            id,
            base_price,
            is_active,
            gallery_images,
            product_variants ( image_url )
          )
        `)
        .limit(6),

      // How many sofas are actually live. head:true means the rows are counted
      // server-side and none of them are transferred.
      // Sofas only - the beds and mattresses are counted on their own pages.
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true).eq('product_type', 'sofa'),

      // The most recent approved reviews, for the homepage ticker. order_id is
      // what makes a review a verified purchase rather than an open comment.
      supabase
        .from('reviews')
        .select('id, rating, comment, customer_name, order_id, products ( title )')
        .eq('is_approved', true)
        .not('comment', 'is', null)
        .order('created_at', { ascending: false })
        .limit(12),

      // The sofa the hero photograph is of, pinned by slug so an upload cannot
      // move it — see HERO_PRODUCT_SLUG. Same shape as the featured read above,
      // because the hero reads the same fields off it. Resolves to null when
      // the pin is unset or names something inactive, and the hero then falls
      // back to the first featured product exactly as it used to.
      HERO_PRODUCT_SLUG
        ? supabase
            .from('products')
            .select('id, title, slug, base_price, was_price, gallery_images, average_rating, review_count, product_variants(id, image_url, color, color_hex, price_adjustment, priority), categories!products_category_id_fkey(slug, name), product_categories(categories(slug, name)), main_collections(slug)')
            .eq('slug', HERO_PRODUCT_SLUG)
            .eq('is_active', true)
            .order('priority', { referencedTable: 'product_variants', ascending: true })
            .maybeSingle()
            .then(r => r.data)
        : Promise.resolve(null),

      // The fabric library, for the "build your own" board's count.
      getFabricLibrary(supabase),

      // The beds, for their own rail - dearest first like every listing.
      // Their cheapest variant (the single frame) leads, which is the
      // "from" price the card prints.
      supabase
        .from('products')
        .select('id, title, slug, base_price, was_price, gallery_images, average_rating, review_count, product_variants(id, image_url, color, color_hex, price_adjustment, priority), categories!products_category_id_fkey(slug, name), product_categories(categories(slug, name))')
        .eq('is_active', true)
        .eq('product_type', 'bed')
        .order('is_featured', { ascending: false, nullsFirst: false })
        .order('base_price', { ascending: false })
        .order('priority', { referencedTable: 'product_variants', ascending: true })
        .limit(6),

      // The owner's homepage picks (constants/homePicks.ts), read live.
      supabase
        .from('products')
        .select('id, title, slug, base_price, was_price, gallery_images, average_rating, review_count, product_variants(id, image_url, color, color_hex, price_adjustment, priority), categories!products_category_id_fkey(slug, name), product_categories(categories(slug, name))')
        .eq('is_active', true)
        .in('slug', [...HOME_PICKS])
        .order('priority', { referencedTable: 'product_variants', ascending: true }),
    ]);

    // The "build your own" board - the frame it is photographed with, the
    // cheapest 3 seater and the fabric count. Shared with the free-samples
    // page, which carries the same section. After the reads above because it
    // needs the library.
    const buildTeaser = await getBuildTeaser(fabricLibrary, supabase);

    return { categories, categoryStats, featuredProducts: orderHomePicks(pickedProducts ?? [], featuredProducts ?? []), groupsData, sofaCount, reviewRows, heroProduct, buildTeaser, bedProducts };
  },
  ['uksofashop-home-data-v4'], // v4: Run 11 best sellers
  { revalidate: 300, tags: ['home'] },
);

export default async function HomePage() {
  const {
    categories, categoryStats, featuredProducts, groupsData, sofaCount, reviewRows, heroProduct, buildTeaser, bedProducts,
  } = await getHomeData();
  // The Christmas band's sofas (cached, ten minutes). The band itself draws only 14 Nov to 25 Dec.
  const seasonItems = await getSeasonProducts();

  // "from £149" under Fabric Sofas was the Sims footstool. The tile says
  // "sofas", so the price anchor is the cheapest thing that is one: footstools
  // and armchairs still count towards the tile's total, they just cannot set
  // its price.
  // The rule itself lives in utils/collections.ts now — the collections pages
  // ask it the same question.
  const stats = new Map<string, { fromPrice: number | null; count: number }>();
  for (const row of categoryStats ?? []) {
    const price = Number(row.base_price);
    if (!Number.isFinite(price)) continue;
    const anchors = priceAnchors(row.title);
    for (const pc of row.product_categories ?? []) {
      const id = pc.category_id;
      if (!id) continue;
      const seen = stats.get(id) ?? { fromPrice: null, count: 0 };
      stats.set(id, {
        fromPrice: anchors ? (seen.fromPrice === null ? price : Math.min(seen.fromPrice, price)) : seen.fromPrice,
        count: seen.count + 1,
      });
    }
  }

  const categoriesData = categories?.map(cat => ({
    ...cat,
    image_url: cat.image_url ?? undefined,
    fromPrice: stats.get(cat.id)?.fromPrice ?? null,
    productCount: stats.get(cat.id)?.count ?? 0,
  })) ?? [];

  // The card's variant shape: image_url is undefined rather than null, because
  // that is what <Image src> will accept.
  const toCardShape = <T extends { product_variants?: { id: string; image_url: string | null; color: string | null; color_hex: string | null }[] | null }>(product: T) => ({
    ...product,
    product_variants: (product.product_variants ?? []).map(variant => ({
      id: variant.id,
      image_url: variant.image_url ?? undefined,
      color: variant.color,
      color_hex: variant.color_hex,
    })),
  });

  const productsData = (featuredProducts ?? []).map(toCardShape);

  const collectionsData = summariseCollections(groupsData);

  // The site's own reviews first, then the ones gathered elsewhere (see
  // constants/socialReviews.ts) - stars only where the customer gave some.
  const reviews: HomeReview[] = [
    ...(reviewRows ?? []).map(r => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      customerName: r.customer_name,
      verified: Boolean(r.order_id),
      productTitle: r.products?.title ?? null,
    })),
    ...CUSTOMER_REVIEWS.map(r => ({
      id: r.id,
      rating: r.rating ?? null,
      comment: r.truncated ? `${r.quote}…` : r.quote,
      customerName: r.name,
      verified: Boolean(r.verified),
      prompt: r.prompt,
    })),
  ];

  return (
    <>
      {/* Organization is referenced by @id from the Product offers, so the
          seller resolves to one entity rather than being repeated per page.
          WebSite carries the sitelinks search box. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationSchema()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(webSiteSchema()) }} />
      <HomeClient
        categories={categoriesData}
        products={productsData}
        // The pinned sofa the hero is a photograph of. Null falls the hero
        // back to the first featured product — see HERO_PRODUCT_SLUG.
        heroProduct={heroProduct ? toCardShape(heroProduct) : null}
        // Run 9: the hero chip shows the £50 price only for a Made-To-Order sofa.
        heroMadeToOrder={(() => { const mc = (heroProduct as { main_collections?: { slug?: string } | { slug?: string }[] | null } | null)?.main_collections; const one = Array.isArray(mc) ? mc[0] : mc; return one?.slug === 'made-to-order-sofas' })()}
        collections={collectionsData}
        sofaCount={sofaCount ?? 0}
        reviews={reviews}
        buildTeaser={buildTeaser}
        beds={(bedProducts ?? []).map(toCardShape)}
        seasonItems={seasonItems}
      />
    </>
  );
}