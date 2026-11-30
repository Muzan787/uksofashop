// src/constants/orderAdConsent.ts
//
// Run 11: the optional, unticked checkout box. The version is stored with
// every tick (order_ad_consent.wording_version), so a change of words is a
// new version and old ticks keep the words they were given under.

export const ORDER_AD_CONSENT_VERSION = 'ukss-order-meta-2026-12-01-v1'

export const ORDER_AD_CONSENT_LABEL = 'Let us tell Meta (Facebook and Instagram) about this order'

export const ORDER_AD_CONSENT_DETAIL =
  'Optional. It helps us see which of our ads work. For this order only, we send Meta a scrambled (hashed) copy of your email and phone, the order value and, if you came from one of our ads, which ad. No cookies are set. Leave it unticked and nothing changes.'
