// src/utils/checkoutStep.ts
//
// Run 28 (31 Dec 2026): which checkout step an address opens on.
//
// "Buy this now" used to open the basket page. In the 28 days to 31 December
// 199 of the 336 visits that saw the basket got there within ten seconds of
// adding a sofa, from that button, and half of them left on the page: it
// repeated what the "Added to your cart" box had just said. So the button now
// opens the delivery step, with the basket one tap back.
//
// The step is in the address, so the phone's Back button moves between the
// two steps and a refresh keeps the one that was open.

export const DELIVERY_STEP_HREF = '/checkout?step=delivery'

export function stepFromSearch(search: string): 'cart' | 'details' {
  return new URLSearchParams(search).get('step') === 'delivery' ? 'details' : 'cart'
}
