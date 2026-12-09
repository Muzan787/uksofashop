'use client';
// src/components/Product/FabricChoice.tsx

import { SAMPLE_FEE } from '@/constants/swatches';
import { DEPOSIT, fabricNeedsDeposit } from '@/constants/deposit';
import Image from 'next/image';
import { ChevronRight, Info, Palette, Undo2 } from 'lucide-react';
import { blurDataURL } from '@/utils/cloudinary';
import type { Fabric, FabricCollection } from './types';

interface Props {
  collections: FabricCollection[];
  selected: Fabric | null;
  /** Opens the picker. The dialog itself is rendered by the page, because
   *  choosing a fabric there puts the sofa in the cart - see FabricDialog. */
  onOpen: () => void;
  /** Drops the chosen fabric and goes back to the colour photographed. */
  onClear: () => void;
}

/**
 * The fabric range, on made-to-order products only.
 *
 * SECOND CHOICE, NOT THE ONLY ONE (Muaz, 2026-10-30). Until then a
 * made-to-order sofa could not reach the cart without a fabric from the
 * library: "Add to cart" opened the picker. But some frames are photographed
 * in a colour the library does not carry - the Oakland in Tan Faux Leather,
 * the Bishop in Truffle Tokyo - and the workshop makes those too. So the
 * page now treats the colour in the photograph the way it treats a recliner's:
 * it is selected, and "Add to cart" buys it. The range is the "or" underneath
 * it, and opens only when this is tapped.
 *
 * It sits directly under the colour row, below the photograph, because it is
 * the alternative to that row and reads as one with it.
 *
 * "Fabric" means what the sofa will actually be built in - picking one changes
 * the order, and cannot change the photograph, because there isn't one of this
 * frame in that fabric and inventing it would be a lie the customer only
 * discovers on delivery day.
 */
export default function FabricChoice({ collections, selected, onOpen, onClear }: Props) {
  if (collections.length === 0) return null;

  const total = collections.reduce((n, c) => n + c.fabrics.length, 0);

  // Run 16/17: real swatches from the chooser instead of a palette icon. One
  // from each collection first, so the strip shows the range (chenille,
  // velvet, leather...) rather than five greys; a library with fewer than five
  // collections tops up from the next fabrics so there are always five when
  // five exist. The badge is the real remainder (70 fabrics -> +65).
  const PREVIEW = 5;
  const preview: Fabric[] = collections.map(c => c.fabrics[0]).filter(Boolean).slice(0, PREVIEW);
  for (const c of collections) {
    for (const f of c.fabrics) {
      if (preview.length >= PREVIEW) break;
      if (!preview.some(p => p.id === f.id)) preview.push(f);
    }
  }
  const remaining = total - preview.length;

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={onOpen}
        className={`hover-btn flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md border p-2 text-left ${
          selected
            ? 'border-ink-900 bg-calico-50 shadow-e1'
            : 'border-dashed border-calico-300 bg-calico-50'
        }`}
      >
        {selected ? (
          <span
            aria-hidden="true"
            className="relative block h-11 w-11 shrink-0 overflow-hidden rounded-sm bg-calico-200 shadow-[inset_0_0_0_1px_rgba(25,28,27,0.18)]"
            style={selected.hex ? { background: selected.hex } : undefined}
          >
            {selected.image && (
              <Image
                src={selected.image}
                alt=""
                fill
                sizes="44px"
                placeholder="blur"
                blurDataURL={blurDataURL(selected.image)}
                className="object-cover"
              />
            )}
          </span>
        ) : preview.length > 0 ? (
          // Run 17: compact on purpose. Below 1024px the five real swatches and
          // the exact remainder sit in a 40px cluster, the same slot the old
          // palette icon used, so the heading and the sample terms keep the
          // lines they had (measured against the live layout at 320-1440px).
          // From 1024px, where the column has room, they sit in a short strip.
          <>
            <span aria-hidden="true" data-testid="fabric-preview" className="grid h-10 w-10 shrink-0 grid-cols-[repeat(3,11px)] content-center gap-y-0.5 lg:hidden">
              {preview.map(f => (
                <Swatch key={f.id} fabric={f} className="h-[18px] w-[18px]" />
              ))}
              {remaining > 0 && (
                <span className="relative grid h-[18px] min-w-[18px] place-items-center rounded-pill px-[2px] bg-ink-900 font-data text-[8px] font-semibold leading-none tabular-nums text-calico-50 shadow-[0_0_0_1.5px_var(--color-calico-50)]">
                  +{remaining}
                </span>
              )}
            </span>
            <span aria-hidden="true" className="hidden shrink-0 items-center lg:flex">
              {preview.map((f, i) => (
                <Swatch key={f.id} fabric={f} className={`h-8 w-8 ${i ? '-ml-2.5' : ''}`} />
              ))}
              {remaining > 0 && (
                <span className="relative -ml-2.5 grid h-8 min-w-8 place-items-center rounded-pill bg-ink-900 px-2 font-data text-[11px] font-semibold tabular-nums text-calico-50 shadow-[0_0_0_2px_var(--color-calico-50)]">
                  +{remaining}
                </span>
              )}
            </span>
          </>
        ) : (
          <span
            aria-hidden="true"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-sm border border-ember-500/25 bg-ember-50"
          >
            <Palette className="h-5 w-5 text-ember-700" strokeWidth={1.5} />
          </span>
        )}

        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body-sm font-semibold text-ink-900">
            {selected
              ? `Building in ${selected.collectionName} ${selected.name}`
              : `Or choose from ${total} fabric options`}
          </span>
          <span className="mt-0.5 text-caption leading-snug text-ink-500">
            {selected
              ? `${selected.code} · same price · tap to change`
              : `Same price · samples ${SAMPLE_FEE}, refunded on order`}
          </span>
        </span>

        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-ink-500" />
      </button>

      {selected && fabricNeedsDeposit(selected.code) && (
        <p className="m-0 mt-2 flex gap-2 text-caption leading-relaxed text-ink-600">
          <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ember-700" />
          <span>{DEPOSIT.fabric}</span>
        </p>
      )}

      {selected && (
        <button
          type="button"
          onClick={onClear}
          className="hover-link mt-1 inline-flex min-h-11 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-body-sm font-semibold text-ink-700"
        >
          <Undo2 aria-hidden="true" className="h-4 w-4 text-ink-500" />
          Use the colour in the photo instead
        </button>
      )}
    </div>
  );
}

/** One round fabric swatch: the real swatch photo, or its colour. */
function Swatch({ fabric, className }: { fabric: Fabric; className: string }) {
  return (
    <span
      className={`relative block overflow-hidden rounded-pill bg-calico-200 shadow-[0_0_0_1.5px_var(--color-calico-50)] ${className}`}
      style={fabric.hex ? { background: fabric.hex } : undefined}
    >
      {fabric.image && <Image src={fabric.image} alt="" fill sizes="32px" loading="lazy" className="object-cover" />}
    </span>
  )
}
