'use client'
// src/components/Offer/CardOffer.tsx
//
// Run 11: the offer on product cards (owner rule 11 and 25). With the
// visitor's window open and the product eligible, a card shows the price they
// pay, today's listed price struck beside it, and the saving. Otherwise it
// shows the listed price exactly as before. The eligibility map comes from the
// server (utils/offers/eligibilityServer.ts); the amount from the same rule
// the product page and checkout use (utils/offers/amount.ts).

import { createContext, useContext } from 'react'
import { useOffer } from './OfferProvider'
import { useShopSettings } from '@/components/ShopSettingsProvider'
import { offerAmountFor } from '@/utils/offers/amount'
import type { OfferEligibility } from '@/utils/offers/eligibilityServer'

export const EligibilityContext = createContext<OfferEligibility>({})

export function OfferEligibilityProvider({ value, children }: { value: OfferEligibility; children: React.ReactNode }) {
  return <EligibilityContext.Provider value={value}>{children}</EligibilityContext.Provider>
}

/** £ the visitor's open offer takes off this product at this price, or 0. */
export function useCardOffer(productId: string | undefined, price: number): number {
  const map = useContext(EligibilityContext)
  const { active } = useOffer()
  const { tierAmounts, offerMinPrice } = useShopSettings()
  if (!active || !productId) return 0
  const amount = offerAmountFor(map[productId] ?? null, price, tierAmounts, offerMinPrice)
  return amount > 0 && amount < price ? amount : 0
}

const pounds = (n: number) => `£${Math.round(n).toLocaleString('en-GB')}`

/**
 * Run 11: a compact price for lists (search results): the price paid with the
 * visitor's open offer and the listed price struck beneath; the listed price
 * alone otherwise. `dark` is for ink grounds.
 */
export function OfferPriceInline({ productId, price, dark = false }: { productId: string; price: number; dark?: boolean }) {
  const off = useCardOffer(productId, price)
  return (
    <span className="flex shrink-0 flex-col items-end leading-tight">
      <span className={`font-data text-data tabular-nums ${dark ? 'text-ember-300' : 'text-ink-900'}`}>{pounds(price - off)}</span>
      {off > 0 && (
        <s className={`font-data text-caption tabular-nums ${dark ? 'text-calico-300' : 'text-ink-500'}`}>
          <span className="sr-only">Listed </span>{pounds(price)}
        </s>
      )}
    </span>
  )
}
