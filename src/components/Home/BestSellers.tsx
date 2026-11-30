'use client';
// src/components/Home/BestSellers.tsx
//
// Run 11 (owner, 30 Nov): the homepage's first product section is the shop's
// real best sellers, read from the order table (constants/homePicks.ts holds
// the ranking and its date range). Drawn with the Heartwell card language the
// owner liked, in UKSS colours: a rounded white card, the sofa on a calico
// photo band, the name, the price paid with today's listed price struck, and
// a solid offer chip. On the light ground, so the page alternates light and
// dark instead of stacking dark sections under the hero. The No.1 seller is
// drawn big; the next four sit beside or below it.

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Star } from 'lucide-react';
import { blurDataURL } from '@/utils/cloudinary';
import { useCardOffer } from '@/components/Offer/CardOffer';
import { useSeasonPhase } from '@/components/Season/useSeasonPhase';
import { seasonOfferName } from '@/utils/seasonal';
import type { ProductCardData } from '@/components/Product/ProductCard';
import { BEST_SELLER_PERIOD } from '@/constants/homePicks';

const pounds = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

/**
 * The shared big product card (best sellers on light, Christmas band on dark).
 * `rank` draws No.1-No.5; `badge` a plain label.
 */
export function SellerCard({ item, rank, big = false, badge, tone = 'light', bigPhoneOnly = false }: {
  item: ProductCardData; rank?: number; big?: boolean; badge?: string; tone?: 'light' | 'dark';
  /** Big below lg only; from lg it matches its neighbours (Christmas band). */
  bigPhoneOnly?: boolean;
}) {
  const off = useCardOffer(item.id, item.price);
  const offerName = (seasonOfferName(useSeasonPhase()) ?? 'Online offer').replace(' offer', '');
  const hasReviews = (item.reviewCount ?? 0) > 0 && (item.averageRating ?? 0) > 0;
  const dark = tone === 'dark';
  return (
    // data-journey-product: a tap counts as a product click in Admin -> Journeys.
    <article data-journey-product={item.id} className={`group relative flex h-full flex-col overflow-hidden rounded-lg border shadow-e1 transition-[border-color,transform,box-shadow] duration-base ease-out-expo hover:-translate-y-0.5 hover:shadow-e2 ${
      dark ? 'border-calico-50/10 bg-ink-800/70 hover:border-ember-500/50' : 'border-calico-300 bg-white hover:border-ember-500/40'
    }`}>
      <div className={`relative w-full overflow-hidden ${dark ? 'bg-ink-700' : 'bg-calico-100'} ${big ? (bigPhoneOnly ? 'aspect-[4/3] lg:aspect-square' : 'aspect-[4/3]') : 'aspect-square'}`}>
        {item.image && (
          <Image
            src={item.image}
            alt={item.title}
            fill
            sizes={big ? '(max-width: 1024px) 92vw, 50vw' : '(max-width: 1024px) 46vw, 25vw'}
            placeholder="blur"
            blurDataURL={blurDataURL(item.image)}
            className="object-cover transition-transform duration-settle ease-out-expo group-hover:scale-[1.03]"
          />
        )}
        {rank ? (
          <span className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-caption font-bold ${rank === 1 ? 'btn-ember bg-ember-500 text-ink-900 shadow-ember' : 'bg-ink-900/85 text-calico-50'}`}>
            No.{rank}{rank === 1 && <span className="font-semibold"> best seller</span>}
          </span>
        ) : badge ? (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center rounded-pill bg-ink-900/85 px-2.5 py-1 text-caption font-semibold text-calico-50">{badge}</span>
        ) : null}
      </div>
      <div className={`flex flex-1 flex-col border-t ${dark ? 'border-calico-50/10' : 'border-calico-200'} ${big ? (bigPhoneOnly ? 'p-4 sm:p-5 lg:p-3' : 'p-4 sm:p-5') : 'p-3'}`}>
        <h3 className={`m-0 font-display font-semibold leading-snug ${dark ? 'text-calico-50' : 'text-ink-900'} ${big ? (bigPhoneOnly ? 'text-h3 lg:line-clamp-2 lg:text-body-sm' : 'text-h3') : 'line-clamp-2 text-body-sm'}`}>
          <Link href={item.href} className="no-underline after:absolute after:inset-0 after:content-['']">{item.title}</Link>
        </h3>
        {big && hasReviews && (
          <p className={`m-0 mt-1 flex items-center gap-1 text-caption ${dark ? 'text-calico-300' : 'text-ink-600'}`}>
            <Star aria-hidden="true" className="h-3.5 w-3.5 fill-ember-500 text-ember-500" />
            {(item.averageRating ?? 0).toFixed(1)} from {item.reviewCount} review{item.reviewCount === 1 ? '' : 's'}
          </p>
        )}
        <div className="mt-auto pt-2.5">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            <span className={`font-display font-semibold tabular-nums ${dark ? 'text-calico-50' : 'text-ink-900'} ${big ? (bigPhoneOnly ? 'text-[26px] leading-none lg:text-h4' : 'text-[26px] leading-none') : 'text-h4 leading-none'}`}>{pounds(item.price - off)}</span>
            {off > 0 && <s className={`font-data text-caption tabular-nums ${dark ? 'text-calico-300' : 'text-ink-500'}`}><span className="sr-only">Listed price </span>{pounds(item.price)}</s>}
          </p>
          {off > 0 && (
            <span className="mt-2 inline-flex items-center rounded-pill bg-ember-500 px-2.5 py-0.5 text-caption font-bold text-ink-900">
              £{Math.round(off)} off, {offerName}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Run 12 (owner: "lots of space where products are not present"). Laptop only:
 * the No.1 seller fills its two-row cell with the photograph and carries its
 * name and price over a dark foot, instead of a short photo above a tall
 * empty white panel.
 */
function FeatureCard({ item }: { item: ProductCardData }) {
  const off = useCardOffer(item.id, item.price);
  const offerName = (seasonOfferName(useSeasonPhase()) ?? 'Online offer').replace(' offer', '');
  const hasReviews = (item.reviewCount ?? 0) > 0 && (item.averageRating ?? 0) > 0;
  return (
    <article data-journey-product={item.id} className="group relative h-full min-h-[520px] overflow-hidden rounded-lg bg-ink-800 shadow-e2">
      {item.image && (
        <Image
          src={item.image}
          alt={item.title}
          fill
          sizes="(max-width: 1240px) 50vw, 620px"
          placeholder="blur"
          blurDataURL={blurDataURL(item.image)}
          className="object-cover transition-transform duration-[1400ms] ease-out-expo group-hover:scale-[1.04]"
        />
      )}
      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-ink-900/95 via-ink-900/35 to-transparent" />
      <span className="btn-ember shadow-ember absolute left-4 top-4 inline-flex items-center gap-1 rounded-pill bg-ember-500 px-3 py-1.5 text-caption font-bold text-ink-900">
        No.1 <span className="font-semibold">best seller</span>
      </span>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-6">
        <div className="min-w-0">
          <p className="eyebrow m-0 text-ember-300">Our most ordered sofa</p>
          <h3 className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-calico-50">
            <Link href={item.href} className="no-underline after:absolute after:inset-0 after:content-['']">{item.title}</Link>
          </h3>
          {hasReviews && (
            <p className="m-0 mt-2 flex items-center gap-1 text-caption text-calico-300">
              <Star aria-hidden="true" className="h-3.5 w-3.5 fill-ember-500 text-ember-500" />
              {(item.averageRating ?? 0).toFixed(1)} from {item.reviewCount} review{item.reviewCount === 1 ? '' : 's'}
            </p>
          )}
          <p className="m-0 mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-[34px] font-semibold leading-none tabular-nums text-calico-50">{pounds(item.price - off)}</span>
            {off > 0 && <s className="font-data text-body-sm tabular-nums text-calico-300"><span className="sr-only">Listed price </span>{pounds(item.price)}</s>}
            {off > 0 && <span className="rounded-pill bg-ember-500 px-2.5 py-0.5 text-caption font-bold text-ink-900">£{Math.round(off)} off, {offerName}</span>}
          </p>
        </div>
        <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-pill bg-calico-50 text-ink-900 transition-transform duration-base ease-out-expo group-hover:translate-x-1">
          <ArrowRight className="h-5 w-5" />
        </span>
      </div>
    </article>
  );
}

export default function BestSellers({ items }: { items: ProductCardData[] }) {
  if (items.length === 0) return null;
  const [first, ...rest] = items;
  const others = rest.slice(0, 4);
  return (
    <section aria-labelledby="best-sellers" className="grain-light grad-calico section-y relative bg-calico-50">
      <div className="relative mx-auto max-w-shell px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <p className="eyebrow m-0 flex items-center gap-2.5 text-ember-700">
              <span aria-hidden="true" className="block h-px w-6 bg-ember-500" />
              Best sellers
            </p>
            <h2 id="best-sellers" className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-ink-900">
              The sofas our customers <span className="text-ember-700">order most.</span>
            </h2>
            <p className="m-0 mt-2 text-caption text-ink-600">Ranked by real orders, {BEST_SELLER_PERIOD}.</p>
          </div>
          <Link href="/shop/all" className="hover-link hidden items-center gap-2 text-body-sm font-semibold text-ink-900 no-underline sm:inline-flex">
            View all sofas <ArrowRight aria-hidden="true" className="h-4 w-4 text-ember-700" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2 lg:gap-5">
          <div className="col-span-2 lg:hidden">
            <SellerCard item={first} rank={1} big />
          </div>
          <div className="hidden lg:col-span-2 lg:row-span-2 lg:block">
            <FeatureCard item={first} />
          </div>
          {others.map((item, i) => (
            <SellerCard key={item.id} item={item} rank={i + 2} />
          ))}
        </div>

        <Link
          href="/shop/all"
          className="hover-btn btn-ember sheen shadow-ember mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-pill bg-ember-500 text-body-sm font-semibold text-ink-900 no-underline sm:hidden"
        >
          View all sofas <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
