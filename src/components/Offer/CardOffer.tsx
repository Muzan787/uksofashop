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

const EligibilityContext = createContext<OfferEligibility>({})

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
