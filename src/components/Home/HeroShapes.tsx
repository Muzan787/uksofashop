// src/components/Home/HeroShapes.tsx
//
// Run 11 (owner: "the hero can do more magic"; Castlery/Loaf quick entry). A
// row of round photo thumbnails at the foot of the hero - one per shape, plus
// beds - so the first screen offers a way into every part of the shop in one
// tap. Real category photographs, real links; scrolls sideways on a phone,
// sits in one line on a laptop.

import Image from 'next/image';
import Link from 'next/link';
import { blurDataURL } from '@/utils/cloudinary';

export interface HeroShape {
  name: string;
  slug: string;
  image_url?: string | null;
}

/** Shorter names for the round chips (the full name stays on the shape cards below). */
const SHORT: Record<string, string> = {
  '3+2 Seaters': '3+2 sets',
  'Corner Sofas': 'Corners',
  'Electric Recliners': 'Electric',
  'Fabric Sofas': 'Fabric',
  'Leather Sofas': 'Leather',
  'Recliners': 'Recliners',
  'U-Shaped Sofas': 'U-shapes',
}

export default function HeroShapes({ shapes }: { shapes: HeroShape[] }) {
  const items = shapes.filter(s => s.image_url).slice(0, 8);
  if (items.length < 3) return null;
  return (
    <nav aria-label="Shop by shape" className="relative z-raised mt-4">
      <ul className="no-scrollbar -mx-4 m-0 flex list-none gap-3 overflow-x-auto px-4 pb-1 pt-1 sm:mx-0 sm:px-0 lg:justify-center">
        {items.map(s => (
          <li key={s.slug} className="shrink-0">
            <Link href={`/shop/${s.slug}`} className="group flex w-[68px] flex-col items-center gap-1.5 no-underline">
              <span className="relative block h-[60px] w-[60px] overflow-hidden rounded-pill ring-2 ring-ember-500/60 ring-offset-2 ring-offset-ink-900 transition-[box-shadow] duration-base ease-out-expo group-hover:ring-ember-300">
                <Image
                  src={s.image_url!}
                  alt=""
                  fill
                  sizes="60px"
                  placeholder="blur"
                  blurDataURL={blurDataURL(s.image_url!)}
                  className="object-cover transition-transform duration-settle ease-out-expo group-hover:scale-110"
                />
              </span>
              <span className="w-full truncate text-center text-[12px] font-semibold leading-tight text-calico-50">
                {SHORT[s.name] ?? s.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
