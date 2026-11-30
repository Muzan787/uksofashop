'use client';
// src/components/Home/StatsBand.tsx
//
// "Where the shop is today" (Run 11 redesign, owner 30 Nov: "the content is
// okay, the presentation is not"). Same four facts and the delivery line, now
// drawn the way the owner likes the complete-sets cards: each fact on a real
// photograph from the shop, darkened at the foot, with the figure set large.
// Two by two on a phone, four across on a laptop.

import Image from 'next/image';
import { CountUp, Reveal } from '@/components/Motion';
import { PROMISES } from '@/constants/promises';
import { blurDataURL } from '@/utils/cloudinary';
import { Truck } from 'lucide-react';

interface Props {
  /** Active products. */
  sofaCount: number;
  /** Categories on the shop. */
  categoryCount: number;
  /** Matching sets. */
  collectionCount: number;
  /** Run 11: up to four of the shop's own photographs, one per fact. */
  images?: (string | null | undefined)[];
}

export default function StatsBand({ sofaCount, categoryCount, collectionCount, images = [] }: Props) {
  const figures: { value: number | null; display?: string; label: string; sub: string }[] = [
    { value: sofaCount, label: 'Sofas', sub: 'Live on the site right now' },
    { value: categoryCount, label: 'Styles', sub: 'Corner, fabric, recliner and more' },
    { value: collectionCount, label: 'Sets', sub: 'Matching pieces, sold together' },
    { value: null, display: '£0', label: 'Up front', sub: 'You pay on the doorstep' },
  ];

  return (
    <section aria-labelledby="shop-today" className="grain-light section-y relative bg-calico-50">
      <div className="relative mx-auto max-w-shell px-4 sm:px-6">
        <p className="eyebrow m-0 flex items-center gap-2.5 text-ember-700">
          <span aria-hidden="true" className="block h-px w-6 bg-ember-500" />
          Where the shop is today
        </p>
        <h2 id="shop-today" className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-ink-900">
          A real shop, with real <span className="text-ember-700">sofas.</span>
        </h2>

        <ul className="m-0 mt-6 grid list-none grid-cols-2 gap-3 p-0 sm:mt-8 sm:gap-4 lg:grid-cols-4 lg:gap-5">
          {figures.map((f, i) => {
            const img = images[i];
            return (
              <li key={f.label}>
                <Reveal delay={i * 0.06} distance={16} amount={0.2} className="h-full">
                  <div className="relative isolate flex aspect-[4/5] h-full flex-col justify-end overflow-hidden rounded-lg bg-ink-900 p-4 shadow-e2 sm:p-5">
                    {img && (
                      <Image
                        src={img}
                        alt=""
                        fill
                        sizes="(max-width: 1024px) 46vw, 24vw"
                        placeholder="blur"
                        blurDataURL={blurDataURL(img)}
                        className="-z-10 object-cover"
                      />
                    )}
                    <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-900 via-ink-900/70 to-ink-900/10" />
                    <p className="m-0 font-display text-[44px] font-semibold leading-none tabular-nums text-calico-50 sm:text-[56px]">
                      {f.value === null ? f.display : <CountUp value={f.value} />}
                    </p>
                    <p className="m-0 mt-1.5 font-display text-h4 font-semibold text-ember-300">{f.label}</p>
                    <p className="m-0 mt-1 text-caption leading-snug text-calico-300">{f.sub}</p>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex items-start gap-3 rounded-lg border border-calico-300 bg-white px-4 py-3 shadow-e1 sm:mt-5 sm:items-center">
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-pill bg-ember-500/10">
            <Truck className="h-4 w-4 text-ember-700" />
          </span>
          <p className="m-0 text-body-sm leading-snug text-ink-700">
            <strong className="font-semibold text-ink-900">{PROMISES.delivery.timingShort}.</strong>{' '}
            {PROMISES.delivery.timingException}
          </p>
        </div>
      </div>
    </section>
  );
}
