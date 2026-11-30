'use client';
// src/components/Product/AddToCartFab.tsx

import { useEffect, useState } from 'react';
import Image from 'next/image';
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
  /** Run 12: the photograph and the chosen colour/fabric, for the laptop bar. */
  image?: string | null;
  detail?: string;
}

/** Run 12: true while the buy box's own Add button is off screen. */
function useMainAddHidden() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const el = document.querySelector('[data-pdp-add]');
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHidden(!e.isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return hidden;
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
export default function AddToCartFab({ price, added, onAdd, title, offerAmount = 0, whatsapp, image, detail }: Props) {
  const pay = Math.max(0, price - offerAmount);
  const mainHidden = useMainAddHidden();
  return (
    <>
      {/* Laptops (Run 12, owner: Heartwell's pinned laptop bar is better than
          the corner pill). A slim bar along the bottom with the photograph,
          name, chosen colour, price and Add - only while the buy box's own
          button is off screen, so there is never a second Add in view. */}
      {mainHidden && (
        <div
          data-journey-section="sticky"
          data-desk-buybar=""
          className="desk-buybar fixed inset-x-0 bottom-0 z-sticky-bar hidden border-t border-calico-300 bg-calico-50/95 shadow-e2 backdrop-blur-sm lg:block"
        >
          <div className="mx-auto flex max-w-shell items-center gap-4 px-6 py-2.5">
            {image && (
              <span className="relative block h-12 w-16 shrink-0 overflow-hidden rounded-sm bg-calico-100">
                <Image src={image} alt="" fill sizes="64px" className="object-cover" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {title && <p className="m-0 truncate font-display text-body font-semibold text-ink-900">{title}</p>}
              {detail && <p className="m-0 truncate text-caption text-ink-600">{detail}</p>}
            </div>
            <p className="m-0 flex shrink-0 items-baseline gap-2">
              <span className="font-display text-h4 font-semibold tabular-nums text-ink-900">£{pay.toFixed(0)}</span>
              {offerAmount > 0 && (
                <s className="font-data text-caption tabular-nums text-ink-500" aria-label={`listed price £${price.toFixed(0)}`}>£{price.toFixed(0)}</s>
              )}
            </p>
            {whatsapp && (
              <a
                href={whatsapp.href}
                onClick={whatsapp.onClick}
                target="_blank"
                rel="noopener noreferrer"
                className="hover-btn flex h-12 shrink-0 items-center gap-2 rounded-pill border border-calico-300 bg-white px-4 text-body-sm font-semibold text-ink-900 no-underline"
              >
                <WhatsAppIcon className="h-5 w-5 text-whatsapp" />
                Ask on WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={onAdd}
              disabled={added}
              aria-live="polite"
              className={`flex h-12 shrink-0 items-center justify-center gap-2 rounded-pill px-7 font-data text-caption font-bold uppercase tracking-[0.08em] transition-[background-color,box-shadow] duration-base ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-900 ${
                added ? 'bg-sage-700 text-calico-50' : 'hover-btn btn-ember sheen metal metal-thin bg-ember-500 text-ink-900 shadow-ember'
              }`}
            >
              {added
                ? <><Check aria-hidden="true" className="h-4 w-4 shrink-0" />Added</>
                : <><ShoppingBag aria-hidden="true" className="h-4 w-4 shrink-0" />Add to basket</>}
            </button>
          </div>
        </div>
      )}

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
