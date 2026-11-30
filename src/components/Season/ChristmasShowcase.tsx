'use client'
// src/components/Season/ChristmasShowcase.tsx
//
// "Made for Christmas" (Run 11 redesign, owner 30 Nov). A festive band on the
// dark brand ground with the quiet snow, three real made-to-order sofas (never
// imported ones, chosen by utils/seasonProducts.ts) drawn as large cards with
// the shared offer price, and the two ways on. In season only (14 Nov to
// 31 Jan; "For the new year" after Christmas). No delivery promise: the link
// goes to the page that explains Christmas timing.
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { MADE_TO_ORDER_HREF } from '@/utils/seasonal'
import type { SeasonProduct, SeasonShape } from '@/utils/seasonProducts'
import { useSeasonPhase } from './useSeasonPhase'
import SeasonalSnow from './SeasonalSnow'
import { SellerCard } from '@/components/Home/BestSellers'

const LABEL: Record<SeasonShape, string> = {
  family: 'Family set', u_shape: 'U-shape', corner: 'Corner sofa', three_two: '3 + 2 set', other: '',
}

export default function ChristmasShowcase({ items }: { items: SeasonProduct[] }) {
  const phase = useSeasonPhase()
  if (phase === 'off' || items.length === 0) return null
  const shown = items.slice(0, 3)
  const newYear = phase === 'new_year'
  return (
    <section data-ground="dark" aria-labelledby="made-for-christmas" className="grad-ink grain relative isolate overflow-hidden bg-ink-900 py-14 sm:py-20">
      <div aria-hidden="true" className="aurora">
        <span className="aurora__warm" />
        <span className="aurora__deep" />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-0">
        <SeasonalSnow className="season-snow--quiet h-full" />
      </div>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 block h-0.5" style={{ backgroundImage: 'var(--grad-rule)' }} />

      <div className="relative mx-auto max-w-shell px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="eyebrow m-0 flex items-center gap-2.5 text-ember-300">
            <span aria-hidden="true" className="block h-px w-6 bg-ember-500" />
            {newYear ? 'For the new year' : 'Made for Christmas'}
          </p>
          <h2 id="made-for-christmas" className="m-0 mt-2 font-display text-h2 font-semibold leading-tight text-calico-50">
            Room for everyone at the table, <span className="text-ember-300">and on the sofa.</span>
          </h2>
          <p className="m-0 mt-3 max-w-[46ch] text-body text-calico-300">
            Family sets, corners and U-shapes, built to your measurements in the fabric you choose.
          </p>
        </div>

        <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 lg:gap-5">
          {shown.map((p, i) => (
            <div key={p.id} className={i === 0 ? 'col-span-2 lg:col-span-1' : ''}>
              <SellerCard
                item={{ id: p.id, title: p.title, slug: p.slug, price: p.price, href: p.href, image: p.image }}
                badge={LABEL[p.shape] || undefined}
                tone="dark"
                big={i === 0}
                bigPhoneOnly
              />
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
          <Link href={MADE_TO_ORDER_HREF} className="hover-btn btn-ember sheen shadow-ember inline-flex h-12 items-center justify-center gap-2 rounded-pill bg-ember-500 px-6 text-body-sm font-semibold text-ink-900 no-underline">
            See made-to-order sofas <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link href={newYear ? '/new-year' : '/christmas'} className="hover-link inline-flex min-h-11 items-center justify-center text-body-sm font-semibold text-calico-50 no-underline">
            {newYear ? 'The New Year offer' : 'Check Christmas delivery'}
          </Link>
        </div>
      </div>
    </section>
  )
}
