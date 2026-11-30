'use client'
// src/components/Home/HeroFacts.tsx
//
// Run 11 (owner rule 19, carried over from Heartwell): three facts under the
// hero - what happens today, what happens on delivery, and the visitor's
// seasonal offer - each on ONE line on a phone (stacked rows there, three
// columns from tablet up). The offer fact appears only while the visitor's own
// window is open (every visitor gets one on their first visit); otherwise the
// third fact is free delivery, so nothing is claimed that is not true for the
// person reading it.

import { CalendarCheck, Truck, Wallet, Tag } from 'lucide-react'
import { useOffer } from '@/components/Offer/OfferProvider'
import { useSeasonPhase } from '@/components/Season/useSeasonPhase'
import { seasonCode, seasonOfferName } from '@/utils/seasonal'
import { MTO_OFFER_AMOUNT } from '@/utils/offers/amount'

export default function HeroFacts() {
  const { active, ready } = useOffer()
  const phase = useSeasonPhase()
  const offerName = seasonOfferName(phase)
  const code = seasonCode(phase)
  const showOffer = Boolean(ready && active && offerName)
  const facts = [
    { icon: CalendarCheck, label: 'Order today', value: 'nothing to pay now' },
    { icon: Wallet, label: 'On delivery', value: 'cash or bank transfer' },
    showOffer
      ? { icon: Tag, label: `Your ${offerName}`, value: `£${MTO_OFFER_AMOUNT} off${code ? ` · ${code}` : ''}` }
      : { icon: Truck, label: 'Delivery', value: 'free to most of the UK' },
  ]
  return (
    <ul
      aria-label="How buying works"
      className="glass-dark-panel relative z-raised m-0 mt-3 grid list-none grid-cols-1 divide-y divide-calico-50/10 rounded-md p-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:mx-auto lg:mt-4 lg:max-w-2xl"
    >
      {facts.map(({ icon: Icon, label, value }, i) => (
        <li key={label} className="flex min-w-0 items-center gap-2 px-3 py-2 sm:flex-col sm:items-start sm:gap-0.5">
          <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${i === 2 && showOffer ? 'text-ember-300' : 'text-calico-300'} sm:hidden`} />
          <span className="min-w-0 truncate text-[13px] leading-tight sm:whitespace-normal">
            <span className={`font-semibold ${i === 2 && showOffer ? 'text-ember-300' : 'text-calico-50'}`}>{label}</span>
            <span className="text-calico-300 sm:hidden">: </span>
            <span className="text-calico-300 sm:block sm:text-calico-50">{value}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
