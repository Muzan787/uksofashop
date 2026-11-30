'use client';
// src/components/Product/PillGroup.tsx

import Link from 'next/link';
import { motion } from 'framer-motion';
import { DUR, EASE } from '@/components/Motion';
import { useReducedMotionSafe } from '@/components/Motion/useReducedMotionSafe';
import { useCardOffer } from '@/components/Offer/CardOffer';


export interface Pill {
  /** Stable identity. The slug for a size, the name for a material. */
  key: string;
  label: string;
  /** Set where choosing this option is a different page rather than a state. */
  href?: string;
  /** Run 11: the option's own product and listed price, drawn small on the tile (with the offer). */
  productId?: string;
  price?: number;
}

interface Props {
  /**
   * Unique per group. Two groups sharing an id would animate their fills into
   * each other — the size pill would fly across and become the material pill.
   */
  layoutId: string;
  /** Accessible name for the set. */
  label: string;
  items: Pill[];
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  /** Told about every tap, link pills included. For the page's telemetry. */
  onItemClick?: (item: Pill) => void;
  /** Appended after the pills — the dashed "Custom size" button. */
  children?: React.ReactNode;
}

/**
 * A row of choices where the selection is a fill that travels.
 *
 * The fill is one element with a `layoutId`, so framer removes it from the old
 * pill and re-inserts it in the new one and animates the gap between the two
 * rather than cross-fading two separate backgrounds. What the customer sees is
 * the ember block sliding across to the option they picked.
 *
 * It sits at `-inset-px` so it covers the pill's own border; without that the
 * hairline stays visible around the fill and the travelling block appears to
 * shrink by a pixel at each end.
 *
 * Every pill is at least 44px tall. These are the page's primary choices and
 * they were 8px-padded chips, which is under every touch-target guideline
 * there is.
 */
/**
 * Run 11 (owner, 30 Nov: the round pills took too much room). The choices are
 * compact rectangular tiles, three to a row on a phone, every option visible
 * (Baymard: buttons, never a dropdown). Each tile names the option and, where
 * the option is its own product, the price it is paid at with the visitor's
 * offer. The selected tile carries an ember border and a soft ember tint that
 * travels between tiles (one element with a layoutId). 48px tall.
 */
function TilePrice({ productId, price, active }: { productId?: string; price: number; active: boolean }) {
  const off = useCardOffer(productId, price);
  return (
    <span className={`relative block font-data text-[12px] font-medium tabular-nums ${active ? 'text-ink-900' : 'text-ink-500'}`}>
      £{Math.round(price - off).toLocaleString('en-GB')}
    </span>
  );
}

export default function PillGroup({ layoutId, label, items, selectedKey, onSelect, onItemClick, children }: Props) {
  const reduced = useReducedMotionSafe();
  const transition = { duration: reduced ? 0 : DUR.base, ease: EASE.out };

  return (
    <div role="group" aria-label={label} className="grid grid-cols-3 gap-2 sm:grid-cols-4">
      {items.map(item => {
        const active = item.key === selectedKey;

        const className =
          'hover-btn relative flex min-h-12 flex-col items-center justify-center rounded-md border bg-white px-1.5 py-1.5 text-center no-underline transition-colors duration-swift ease-out-expo ' +
          (active ? 'border-ember-500 text-ink-900' : 'border-calico-300 text-ink-700 hover:border-ink-400');

        const inner = (
          <>
            {active && (
              <motion.span
                aria-hidden="true"
                layoutId={layoutId}
                transition={transition}
                className="absolute -inset-px rounded-md border-2 border-ember-500 bg-ember-500/10"
              />
            )}
            <span className="relative block text-caption font-semibold leading-tight">{item.label}</span>
            {typeof item.price === 'number' && item.price > 0 && (
              <TilePrice productId={item.productId} price={item.price} active={active} />
            )}
          </>
        );

        return item.href ? (
          <Link
            key={item.key}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            onClick={active ? undefined : () => onItemClick?.(item)}
            className={className}
          >
            {inner}
          </Link>
        ) : (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => {
              onSelect?.(item.key);
              if (!active) onItemClick?.(item);
            }}
            className={className}
          >
            {inner}
          </button>
        );
      })}

      {children}
    </div>
  );
}
