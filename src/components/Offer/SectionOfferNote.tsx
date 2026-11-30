'use client'
// src/components/Offer/SectionOfferNote.tsx
//
// Run 11 (owner: "put Christmas offer £50 off with Shop by shape"). One line
// under a section heading, only while the visitor's own window is open, with
// the code and the real countdown. It names made-to-order sofas because the
// flat £50 is theirs; legacy-tier sofas show their own figure on their cards.

import { Tag } from 'lucide-react'
import { useOffer } from './OfferProvider'
import OfferEndsIn from './OfferEndsIn'
import { useSeasonPhase } from '@/components/Season/useSeasonPhase'
import { seasonCode, seasonOfferName } from '@/utils/seasonal'
import { MTO_OFFER_AMOUNT } from '@/utils/offers/amount'

export default function SectionOfferNote({ className = '', onDark = false }: { className?: string; onDark?: boolean }) {
  const { active, ready } = useOffer()
  const phase = useSeasonPhase()
  const name = seasonOfferName(phase)
  const code = seasonCode(phase)
  if (!ready || !active || !name) return null
  return (
    <p className={`m-0 flex items-center gap-2 rounded-md px-3.5 py-2.5 text-caption text-calico-50 ${onDark ? 'border border-ember-500/40 bg-calico-50/[0.06]' : 'bg-ink-900'} ${className}`}>
      <Tag aria-hidden="true" className="h-4 w-4 shrink-0 text-ember-300" />
      <span className="min-w-0">
        <strong className="font-semibold text-ember-300">{name}: £{MTO_OFFER_AMOUNT} off</strong> every made-to-order sofa
        {code && <> · code <span className="font-data font-bold tracking-wide">{code}</span></>}
        <OfferEndsIn className="text-calico-300" />
      </span>
    </p>
  )
}
