// src/components/Home/CategoryBento.tsx
//
// "Find the shape of your room" (Run 11 redesign, owner 30 Nov: "needs to be
// presented more prettily", as on the Heartwell homepage). The same card
// language as Heartwell, in UKSS colours: a rounded white card, the sofa
// photographed on a calico band, then plain text underneath - the shape, how
// many to choose from, and the cheapest listed price - instead of words laid
// over a dark scrim. Two across on a phone, three on a laptop. Same data and
// links as before.

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Reveal } from '@/components/Motion';
import { staggerDelay } from '@/components/Motion/tokens';
import { blurDataURL } from '@/utils/cloudinary';
import SectionOfferNote from '@/components/Offer/SectionOfferNote';

export interface CategoryTile {
  id: string;
  name: string;
  slug: string;
  image_url?: string | null;
  /** Cheapest active product in the category. */
  fromPrice?: number | null;
  /** How many active products it holds. */
  productCount?: number;
}

const pounds = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`;

// Run 11: this follows the beds rail on the same ground, so it has less top padding (owner: the gap was too big).
export default function CategoryBento({ categories }: { categories: CategoryTile[] }) {
  if (categories.length === 0) return null;

  return (
    <section aria-labelledby="shop-by-shape" className="grain-light relative bg-calico-100 pb-14 pt-6 sm:pb-16 sm:pt-8">
      <div className="relative mx-auto max-w-shell px-4 sm:px-6">
        <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8">
          <div className="min-w-0">
            <p className="eyebrow m-0 flex items-center gap-2.5 text-ember-700">
              <span aria-hidden="true" className="block h-px w-6 bg-ember-500" />
              Shop by shape
            </p>
            <h2 id="shop-by-shape" className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-ink-900">
              Find the shape of your <span className="text-ember-700">room.</span>
            </h2>
          </div>
          <Link href="/shop/all" className="hover-link inline-flex shrink-0 items-center gap-1.5 text-body-sm font-semibold text-ink-900 no-underline">
            All sofas <ArrowRight aria-hidden="true" className="h-4 w-4 text-ember-700" />
          </Link>
        </div>

        {/* Run 11: shop by budget, one tap to a filtered list (the shop pages
            already take ?min / ?max on the listed price). */}
        <SectionOfferNote className="mb-3" />

        <nav aria-label="Shop by budget" className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {[
            { href: '/shop/all?max=500', label: 'Under £500' },
            { href: '/shop/all?min=500&max=800', label: '£500 – £800' },
            { href: '/shop/all?min=800', label: '£800 and over' },
            { href: '/collection/made-to-order-sofas', label: 'Made to order' },
            { href: '/collection/imported-sofas', label: 'Ready made' },
          ].map(chip => (
            <Link key={chip.href} href={chip.href} className="hover-btn inline-flex min-h-11 shrink-0 items-center rounded-pill border border-calico-300 bg-white px-4 text-body-sm font-semibold text-ink-900 no-underline shadow-e1 hover:border-ember-500/50">
              {chip.label}
            </Link>
          ))}
        </nav>

        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:gap-4 lg:grid-cols-3 lg:gap-5">
          {categories.map((cat, i) => (
            <li key={cat.id}>
              <Reveal delay={staggerDelay(i)} distance={18} amount={0.15} className="h-full">
                <Link
                  href={`/shop/${cat.slug}`}
                  data-cursor="view"
                  className="group flex h-full flex-col overflow-hidden rounded-lg border border-calico-300 bg-white no-underline shadow-e1 transition-[box-shadow,transform,border-color] duration-base ease-out-expo hover:-translate-y-0.5 hover:border-ember-500/40 hover:shadow-e2"
                >
                  <span className="relative block aspect-[4/3] w-full overflow-hidden bg-calico-100">
                    {cat.image_url ? (
                      <Image
                        src={cat.image_url}
                        alt=""
                        fill
                        sizes="(max-width: 1024px) 46vw, 30vw"
                        placeholder="blur"
                        blurDataURL={blurDataURL(cat.image_url)}
                        className="object-cover transition-transform duration-settle ease-out-expo group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span className="absolute inset-0 bg-calico-200" />
                    )}
                  </span>
                  <span className="flex flex-1 flex-col gap-1 border-t border-calico-200 p-3 sm:p-4">
                    <span className="font-display text-body font-semibold leading-tight text-ink-900 sm:text-h4">{cat.name}</span>
                    <span className="text-caption leading-snug text-ink-600">
                      {typeof cat.productCount === 'number' && cat.productCount > 0 && <>{cat.productCount} to choose</>}
                      {typeof cat.fromPrice === 'number' && cat.fromPrice > 0 && (
                        <>{cat.productCount ? ', ' : ''}from <strong className="font-data font-semibold tabular-nums text-ink-900">{pounds(cat.fromPrice)}</strong></>
                      )}
                    </span>
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
