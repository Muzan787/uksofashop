'use client';
// src/components/Home/BestSellers.tsx
//
// Run 11 (owner, 30 Nov): the homepage's first product section is the shop's
// real best sellers, read from the order table (constants/homePicks.ts holds
// the ranking and its date range), on the dark brand ground so it stands out
// from the calico sections around it. The No.1 seller is drawn big; the next
// four sit beside or below it; the last tile is the way into the whole range.
// Every price is the shared offer price (price paid, listed price struck,
// "Christmas offer −£50") from components/Offer/CardOffer.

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

/** The dark product card (best sellers, Christmas band). `rank` draws No.1-No.5; `badge` a plain label. */
export function SellerCard({ item, rank, big = false, badge }: { item: ProductCardData; rank?: number; big?: boolean; badge?: string }) {
  const off = useCardOffer(item.id, item.price);
  const offerName = seasonOfferName(useSeasonPhase()) ?? 'Online offer';
  const hasReviews = (item.reviewCount ?? 0) > 0 && (item.averageRating ?? 0) > 0;
  return (
    <article className={`group relative flex h-full flex-col overflow-hidden rounded-md border border-calico-50/10 bg-ink-800/60 shadow-e2 transition-[border-color,transform] duration-base ease-out-expo hover:-translate-y-0.5 hover:border-ember-500/50 ${big ? '' : ''}`}>
      <div className={`relative w-full overflow-hidden bg-ink-700 ${big ? 'aspect-[4/3]' : 'aspect-square'}`}>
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
          <span className={`absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 font-data text-caption font-bold uppercase tracking-wider ${rank === 1 ? 'btn-ember bg-ember-500 text-ink-900' : 'bg-ink-900/85 text-ember-300'}`}>
            No.{rank}{rank === 1 && <span className="normal-case tracking-normal"> best seller</span>}
          </span>
        ) : badge ? (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center rounded-pill bg-ink-900/85 px-2.5 py-1 text-caption font-semibold text-ember-300">{badge}</span>
        ) : null}
      </div>
      <div className={`flex flex-1 flex-col ${big ? 'p-4 sm:p-5' : 'p-3'}`}>
        <h3 className={`m-0 font-semibold leading-snug text-calico-50 ${big ? 'font-display text-h3' : 'line-clamp-2 text-body-sm'}`}>
          <Link href={item.href} className="no-underline after:absolute after:inset-0 after:content-['']">{item.title}</Link>
        </h3>
        <div className="mt-auto pt-2">
          <p className="m-0 flex flex-wrap items-baseline gap-x-2">
            <span className={`font-data font-bold tabular-nums text-ember-300 ${big ? 'text-h3' : 'text-body'}`}>{pounds(item.price - off)}</span>
            {off > 0 && <s className="font-data text-caption tabular-nums text-calico-300"><span className="sr-only">Listed price </span>{pounds(item.price)}</s>}
          </p>
          {off > 0 && <p className="m-0 mt-0.5 text-caption font-semibold text-sage-300">{offerName} −{pounds(off)}</p>}
          {big && hasReviews && (
            <p className="m-0 mt-2 flex items-center gap-1 text-caption text-calico-300">
              <Star aria-hidden="true" className="h-3.5 w-3.5 fill-ember-300 text-ember-300" />
              {(item.averageRating ?? 0).toFixed(1)} from {item.reviewCount} review{item.reviewCount === 1 ? '' : 's'}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export default function BestSellers({ items }: { items: ProductCardData[] }) {
  if (items.length === 0) return null;
  const [first, ...rest] = items;
  const others = rest.slice(0, 4);
  return (
    <section data-ground="dark" aria-labelledby="best-sellers" className="grad-ink grain relative isolate overflow-hidden bg-ink-900 py-14 sm:py-20">
      <div aria-hidden="true" className="aurora">
        <span className="aurora__warm" />
        <span className="aurora__deep" />
      </div>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 block h-0.5" style={{ backgroundImage: 'var(--grad-rule)' }} />

      <div className="relative mx-auto max-w-shell px-4 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <p className="eyebrow m-0 flex items-center gap-2.5 text-ember-300">
              <span aria-hidden="true" className="block h-px w-6 bg-ember-500" />
              Best sellers
            </p>
            <h2 id="best-sellers" className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-calico-50">
              The sofas our customers <span className="text-ember-300">order most.</span>
            </h2>
            <p className="m-0 mt-2 text-caption text-calico-300">Ranked by real orders, {BEST_SELLER_PERIOD}.</p>
          </div>
          <Link href="/shop/all" className="hover-link hidden items-center gap-2 text-body-sm font-semibold text-calico-50 no-underline sm:inline-flex">
            View all sofas <ArrowRight aria-hidden="true" className="h-4 w-4 text-ember-300" />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:grid-rows-2">
          <div className="col-span-2 lg:row-span-2">
            <SellerCard item={first} rank={1} big />
          </div>
          {others.map((item, i) => (
            <SellerCard key={item.id} item={item} rank={i + 2} />
          ))}
        </div>

        <Link
          href="/shop/all"
          className="hover-btn btn-ember sheen shadow-ember mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-pill bg-ember-500 font-data text-caption font-bold uppercase tracking-[0.08em] text-ink-900 no-underline sm:hidden"
        >
          View all sofas <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
