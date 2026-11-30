'use client';
// src/components/Product/AddToCartFab.tsx

import { Check, ShoppingBag } from 'lucide-react';
import WhatsAppIcon from './WhatsAppIcon';
import LogoHat from '@/components/Season/LogoHat';

interface Props {
  price: number;
  added: boolean;
  onAdd: () => void;
  /** Run 11: the product's name, for the phone bar. */
  title?: string;
  /**
   * Run 11: the £ the visitor's open offer window takes off this sofa (0 when
   * there is no window or the sofa does not qualify). The phone bar shows the
   * price they will pay, with today's listed price struck beside it.
   */
  offerAmount?: number;
  /** Run 11: the product WhatsApp link for the phone bar's middle button. */
  whatsapp?: { href: string; onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void };
}

/**
 * Add to basket, on screen for the whole page (Muaz, 2026-10-26), with the
 * buy box's own handler and therefore the same AddToCart event.
 *
 * LAPTOPS: the compact ember pill in the bottom-left corner, opposite the
 * WhatsApp pill (2026-10-30 decision, unchanged).
 *
 * PHONES (Run 11 command): a full-width pinned bar, the same pattern as the
 * basket and checkout -
 *   [ name / price ] [ WhatsApp ] [ Add to basket ]
 * It stands on top of the cookie sheet (--consent-h) so the button is never
 * covered, and the floating WhatsApp pill stands down while it is there
 * (html:has([data-bar-whatsapp]) in globals.css).
 *
 * The fixed positioning is on a wrapper rather than on the button because
 * `.sheen` (globals.css) sets `position: relative`, which beats `fixed`.
 */
export default function AddToCartFab({ price, added, onAdd, title, offerAmount = 0, whatsapp }: Props) {
  const pay = Math.max(0, price - offerAmount);
  return (
    <>
      {/* Laptops: the pill. */}
      <div
        data-journey-section="sticky"
        className="fab-offset fixed left-4 z-sticky-bar hidden transition-[bottom] duration-base ease-out-expo lg:block"
      >
        <button
          type="button"
          onClick={onAdd}
          disabled={added}
          aria-live="polite"
          className={`flex h-11 items-center gap-1.5 rounded-pill px-3.5 font-data text-eyebrow font-bold uppercase tracking-[0.06em] transition-[background-color,box-shadow] duration-base ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900 ${
            added
              ? 'bg-sage-700 text-calico-50'
              : 'hover-btn btn-ember sheen metal metal-thin bg-ember-500 text-ink-900 shadow-ember'
          }`}
        >
          {added ? (
            <>
              <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Added</span>
            </>
          ) : (
            <>
              <ShoppingBag aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">
                <span className="sr-only">Add to cart, </span>
                <span aria-hidden="true">Add · </span>£{pay.toFixed(0)}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Phones: the pinned bar. */}
      <div className="lg:hidden">
        <div
          data-journey-section="sticky"
          data-bottom-bar=""
          data-buy-bar="product"
          className="checkout-bar fixed inset-x-0 z-sticky-bar border-t border-calico-300 bg-calico-50/95 shadow-e2 backdrop-blur-sm"
        >
          <div className="flex items-center gap-2.5 px-3 py-2.5">
            <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-center">
              {title && <span className="truncate text-caption font-semibold leading-tight text-ink-900">{title}</span>}
              <span className="flex items-baseline gap-1.5">
                <span className="font-data text-body font-bold tabular-nums text-ink-900">£{pay.toFixed(0)}</span>
                {offerAmount > 0 && (
                  <s className="font-data text-caption tabular-nums text-ink-500" aria-label={`listed price £${price.toFixed(0)}`}>£{price.toFixed(0)}</s>
                )}
              </span>
            </div>

            {whatsapp && (
              <a
                href={whatsapp.href}
                onClick={whatsapp.onClick}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ask about this sofa on WhatsApp"
                data-bar-whatsapp=""
                className="hover-btn btn-whatsapp shadow-whatsapp relative flex h-12 w-12 shrink-0 items-center justify-center rounded-pill bg-whatsapp text-ink-900 no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900"
              >
                <span className="relative inline-flex">
                  <LogoHat placement="-left-2 -top-3 h-[16px] w-[20px] -rotate-[18deg]" />
                  <WhatsAppIcon className="h-6 w-6" />
                </span>
              </a>
            )}

            <button
              type="button"
              onClick={onAdd}
              disabled={added}
              aria-live="polite"
              className={`flex h-12 shrink-0 items-center justify-center gap-2 rounded-pill px-5 font-data text-caption font-bold uppercase tracking-[0.08em] transition-[background-color,box-shadow] duration-base ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900 ${
                added ? 'bg-sage-700 text-calico-50' : 'hover-btn btn-ember sheen metal metal-thin bg-ember-500 text-ink-900 shadow-ember'
              }`}
            >
              {added
                ? <><Check aria-hidden="true" className="h-4 w-4 shrink-0" />Added</>
                : <><ShoppingBag aria-hidden="true" className="h-4 w-4 shrink-0" />Add to basket</>}
            </button>
          </div>
        </div>
        <div aria-hidden="true" className="h-[72px]" />
      </div>
    </>
  );
}
