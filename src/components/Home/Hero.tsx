// src/components/Home/Hero.tsx

import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Magnetic, Parallax, Reveal, SplitText } from '@/components/Motion';
import { PROMISES } from '@/constants/promises';
import { HOME_ART, hasArt } from '@/constants/homeArt';
import { blurDataURL, darkened, trimmed } from '@/utils/cloudinary';
import ChristmasTree from '@/components/Season/ChristmasTree';
import HeroPriceChip from './HeroPriceChip';
import HeroFacts from './HeroFacts';
import HeroShapes, { type HeroShape } from './HeroShapes';
import HomeSnow from '@/components/Season/HomeSnow';

interface Props {
  /** The sofa in the photograph — a real product, not a stock room. */
  image: string | null;
  /** Its name, so the caption can say what you are looking at. */
  productTitle?: string | null;
  /** Where the photograph's product lives. */
  productHref?: string | null;
  /** Its price, for the chip pinned to the stage. */
  fromPrice?: number | null;
  /**
   * What that price used to be, where the sofa in the photograph is reduced.
   * Struck through beside it on the chip. Null on everything not discounted —
   * see utils/pricing.ts.
   */
  wasPrice?: number | null;
  /** How many sofas are live right now. */
  sofaCount: number;
  /** The pictured sofa is in the Made-To-Order collection (flat £50 offer). */
  madeToOrder?: boolean;
  /** Run 11: round shape thumbnails at the foot of the hero. */
  shapes?: HeroShape[];
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  THE HERO — a lit stage, not a photograph with words on it.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * The hero this replaces was the same thing every furniture site does: a
 * full-bleed room shot, darkened until the copy was legible, with the headline
 * jammed into the bottom-left corner. It had two problems that no amount of
 * type could fix. The photograph was fighting the words for the same pixels,
 * so both lost. And the sofa — the actual product, the thing being sold — was
 * a detail somewhere inside a picture of a room.
 *
 * This is built the other way round. The room is gone. What is left is a dark
 * stage with three drifting washes of light on it, and the sofa standing in
 * the middle of that light with its own shadow on the floor beneath it. The
 * copy sits beside it rather than on top of it, so nothing is competing.
 *
 * ── The five layers, back to front ──────────────────────────────────────────
 *
 *   0. Ink. A flat ink-900 fill, so the section is already the right colour
 *      before a single gradient or image has painted. It also has to match the
 *      announcement bar directly above it exactly — the header floats over
 *      this section transparently with light type, and any step in tone at the
 *      top edge reads as a seam across the whole width of the page.
 *
 *   1. The room, if one has been generated. Darkened at the source by
 *      Cloudinary and run at low opacity: you should feel a space back there
 *      without being able to name anything in it. Optional, and the hero is
 *      designed to look finished without it.
 *
 *   2. The aurora. Three radial washes — an ember key light top left, an
 *      indigo fill top right, an ember bounce off the floor — each drifting on
 *      its own period between 24 and 38 seconds. They never line up twice, so
 *      the lighting is always slightly different from the last time you looked
 *      at it, and it never reads as a loop.
 *
 *   3. Grain, over the gradients rather than under them. A wide dark gradient
 *      bands visibly on an 8-bit phone panel; noise at half strength breaks the
 *      bands up and gives the whole section the tooth of a printed page.
 *
 *   4. The stage and the copy.
 *
 * ── The sofa ────────────────────────────────────────────────────────────────
 *
 * The centrepiece is a cut-out on a transparent ground (see heroSofa in
 * src/constants/homeArt.ts), floating over a pool of ember light with a
 * contact shadow beneath it. The float and the shadow run on the same nine
 * second period and the shadow tightens as the sofa rises — the inversion is
 * what makes it read as an object at a distance from a floor rather than a
 * sticker with a blur behind it.
 *
 * Until that image exists the same slot renders the newest product's own
 * photograph in a framed panel, with the identical pool of light and contact
 * shadow under it. Both are finished designs. The hero never waits on artwork.
 */

export default function Hero({ image, productTitle, productHref, fromPrice, wasPrice, sofaCount, madeToOrder, shapes = [] }: Props) {
  const cutout = hasArt(HOME_ART.heroSofa) ? HOME_ART.heroSofa : null;
  const room = hasArt(HOME_ART.heroRoom) ? HOME_ART.heroRoom : null;

  // The was-price guard now lives in HeroPriceChip (Run 9).

  /*
   * WHY THE HEIGHT IS NOT 100svh.
   *
   * The announcement strip above (2.5rem) pushes the section down, so that
   * much has to come off or the bottom of the hero sits below the fold. On a
   * phone a further 1.5rem comes off so that a sliver of the ember band shows
   * beneath this section on the first screen. That sliver is deliberate: it is
   * the one honest signal on a phone that there is more page below. (It used
   * to be 7rem, to clear a fixed bottom navigation as well; that bar was
   * removed on 2026-09-18.)
   *
   * Desktop only subtracts the announcement.
   */
  return (
    <section
      data-ground="dark"
      className="grain relative isolate flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden bg-ink-900 lg:min-h-[calc(100svh-2.5rem)]"
    >
      {/* ── 1. The room ──────────────────────────────────────────────────────
          This is the homepage LCP element — the largest thing above the fold —
          and it is a backdrop at 30% opacity behind grain, an aurora wash and a
          dark section. So it stays `priority`, because de-prioritising the LCP
          image only makes LCP worse, but it is no longer asked for at full
          fidelity: `sizes` caps at 1600px, since a 4K screen was pulling the
          3840w entry for something nobody can resolve through 70% of a dark
          overlay, and quality drops to 45 for the same reason.

          The sofa cut-out further down keeps full quality. That is the thing
          people actually look at. */}
      {room && (
        <Image
          src={darkened(room, -30, 6)}
          alt=""
          fill
          priority
          quality={45}
          sizes="(max-width: 1600px) 100vw, 1600px"
          placeholder="blur"
          blurDataURL={blurDataURL(room)}
          className="object-cover opacity-30"
        />
      )}

      {/* ── 2. The aurora ────────────────────────────────────────────────── */}
      <div aria-hidden="true" className="aurora">
        <span className="aurora__warm" />
        <span className="aurora__cool" />
        <span className="aurora__deep" />
      </div>

      {/* Deepened at the foot so the section hands over to the ember band
          below it out of shadow rather than out of a bright patch of aurora. */}
      {/* Run 16: the box covers the whole section from its fixed top-left and
          the gradient is drawn into its lower half as a background. A box
          anchored at bottom-0 moved every time the section grew during a slow
          load (lab CLS 0.06-0.10); a background inside a box whose top-left
          never moves is not a layout shift. Pixels are the same. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/55 to-transparent bg-[length:100%_50%] bg-bottom bg-no-repeat"
      />

      {/* Quiet seasonal snow (14 Nov to 25 Dec), behind the copy and the sofa. */}
      <HomeSnow />

      {/* ── 4. The stage ─────────────────────────────────────────────────── */}
      <div className="relative mx-auto flex w-full max-w-shell flex-1 flex-col gap-2 px-4 pb-1 pt-[4.25rem] sm:px-6 lg:grid lg:grid-cols-[1fr_1.08fr] lg:items-center lg:gap-10 lg:pb-4 lg:pt-36">
        {/* ── Copy ──────────────────────────────────────────────────────── */}
        <div className="relative shrink-0">
          {/* Phone tree (360-639px): under the badge, in the gap right of "Sink into" and "something"; measured clear of text and buttons at 360-393px. */}
          <ChristmasTree variant="phone" className="right-1 top-[88px] h-[106px] w-auto" />
          {/* The live badge. A real count of real products, not a claim. */}
          <Reveal distance={12} amount={0.1} className="inline-block">
            <span className="ring-gradient glass-dark-panel inline-flex items-center gap-2.5 rounded-pill py-2 pl-3 pr-4">
              <span aria-hidden="true" className="relative grid h-2 w-2 place-items-center">
                <span className="absolute h-2 w-2 rounded-pill bg-ember-500" />
                <span className="absolute h-2 w-2 rounded-pill bg-ember-500 opacity-60 pulse-dot" />
              </span>
              <span className="eyebrow text-calico-50">{PROMISES.payment.label}</span>
              {sofaCount > 0 && (
                <>
                  <span aria-hidden="true" className="h-3 w-px bg-calico-50/25" />
                  <span className="font-data text-caption tabular-nums text-ember-300">
                    {sofaCount} sofas available
                  </span>
                </>
              )}
            </span>
          </Reveal>

          <SplitText
            as="h1"
            by="word"
            text="Sink into something beautiful."
            emphasise="beautiful."
            emphasisClassName="text-shimmer font-light italic"
            amount={0.1}
            className="mt-4 max-w-[11ch] font-display text-display-xl font-semibold text-calico-50 lg:text-display-l xl:text-[5.25rem] xl:leading-[0.98]"
          />

          {/* Two lines on a phone, and it has to stay two.
              The hero is budgeted to fit one screen — badge, headline, this,
              two buttons, the sofa and the bottom rail — and every line this
              paragraph gains comes straight off the height of the sofa. That is
              also why it steps down to text-body below sm: at text-lead the
              same sentence runs to three lines on a 375px phone, and the sofa
              loses 27px it cannot spare. */}
          <Reveal delay={0.25} distance={16} amount={0.1}>
            <p className="mt-3 max-w-[44ch] text-body text-calico-300 sm:text-lead">
              Fabric sofas made to your size. Delivered free. Pay on arrival.
            </p>
          </Reveal>

          {/* ── The actions ─────────────────────────────────────────────── */}
          <Reveal delay={0.35} distance={16} amount={0.1}>
            <div className="mt-5 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
              <Magnetic className="w-full sm:w-auto">
                <Link
                  href="/shop/all"
                  className="hover-btn sheen metal btn-ember group flex h-14 w-full items-center justify-center gap-3 rounded-pill bg-ember-500 px-8 text-body font-semibold text-ink-900 no-underline shadow-ember sm:w-auto"
                >
                  Shop all sofas
                  <ArrowRight
                    aria-hidden="true"
                    className="h-5 w-5 transition-transform duration-swift ease-out-expo group-hover:translate-x-1"
                  />
                </Link>
              </Magnetic>

              <Link
                href="/collection"
                className="hover-btn hover-btn-dark glass-dark-panel flex h-14 items-center justify-center gap-2 rounded-pill px-7 text-body font-medium text-calico-50 no-underline"
              >
                Shop by collection
              </Link>
            </div>
          </Reveal>

          {/* Run 12: on a laptop the three facts sit under the buttons, so the
              sofa column holds only the sofa and its price. */}
          <div className="hidden lg:block lg:max-w-[34rem] [&>ul]:!mx-0 [&>ul]:!mt-7">
            <HeroFacts />
          </div>

          {/* No promise chips here, deliberately.
              An earlier pass on this hero carried Free Delivery / Cash on
              Delivery / Made to Order as a row of icons under the buttons. They
              wrapped to two lines on a phone, cost 80px of the height the sofa
              needed, and repeated the badge above them and the ember band
              immediately below — which scrolls all four promises at a size you
              can actually read. Three statements of the same three facts inside
              one screen is not emphasis, it is noise. */}
        </div>

        {/* ── The sofa ────────────────────────────────────────────────────
            Two elements, and the outer one is load-bearing.

            Parallax renders an inner wrapper at `height: 100%`, and a
            percentage height only resolves against a parent whose own height
            is DEFINITE. A flex item sized by `flex-1` has a computed height but
            its `height` property is still `auto`, so the percentage fell back
            to auto — the wrapper collapsed to zero, and with it the photograph,
            the pool of light and the contact shadow, leaving the price chip to
            land on top of the buttons. It only held together on desktop, where
            `aspect-[5/4]` happened to give the same box a definite height.

            So the outer div takes the flex sizing and Parallax is absolutely
            positioned inside it, which is definite at every breakpoint.

            The negative margin is the other half of the mobile fix. Inside the
            container's 16px gutters the cut-out renders about 315px wide on a
            375px phone and reads as a thumbnail of a sofa rather than a sofa.
            Bleeding it to both edges gains 32px and, more importantly, makes it
            the full width of the screen — which is what a hero product shot has
            to be. The section clips, so nothing overflows the page. */}
        {/* THE BOX IS THE SHAPE OF THE SOFA, not whatever is left over.
            It used to be `flex-1`, so it took every pixel the copy did not and
            the cut-out — bottom-aligned inside it — left the difference as a
            band of empty stage between the buttons and the sofa. 272px of box
            holding 213px of sofa is 59px of nothing, and no amount of tightening
            the copy above closes it, because the gap grows by exactly as much as
            the copy gives up.
            Sized to the TRIMMED asset's ratio instead (1254×714 after e_trim —
            see utils/cloudinary), so there is no slack to leave. The sofa now
            starts where "Shop by collection" ends, and the spotlight, the
            contact shadow and the price chip all ride up with it because every
            one of them is positioned against this box. Any leftover height falls
            to the bottom of the column, under the sofa, where the floating
            WhatsApp button already lives.
            Replacing HOME_ART.heroSofa with a differently-shaped photograph
            means changing this ratio to match it. */}
        {/* Run 10: the stage and, below it, the price chip - the chip no longer
            sits on the photograph, so it never covers the sofa. */}
        <div className="min-w-0">
        <div className="relative -mx-4 aspect-[1254/714] sm:-mx-6 lg:mx-0 lg:aspect-[5/4]">
          {/* Christmas tree (14 Nov to 25 Dec, 640px and up): at the far right of
              the stage and BEHIND the sofa, because it comes first and Parallax
              comes after. Decoration only; see Season/ChristmasTree.tsx. */}
          <ChristmasTree variant="stage" className="bottom-[4%] right-[1%] z-0 h-[84%] w-auto lg:right-[-2%] lg:h-[80%]" />
          {/* Run 12 (owner: the tree was hidden behind the sofa). On a laptop the
              sofa keeps the left 83% of the stage and the tree stands clear in
              the rest, still behind the sofa's arm. */}
          <Parallax speed={0.1} className="absolute inset-0 lg:right-[17%]">
            {/* The pool of light it stands in. Wider than the sofa and centred
                low, so the brightest part of it is under the seat rather than
                behind the backrest. */}
            <span
              aria-hidden="true"
              className="spotlight left-1/2 top-[54%] h-[125%] w-[142%] -translate-x-1/2 -translate-y-1/2"
            />

            {cutout ? (
              <div className="float-slow absolute inset-0">
                <Image
                  src={trimmed(cutout)}
                  alt={productTitle ? `${productTitle} sofa` : 'Sofa'}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 52vw"
                  className="object-contain object-bottom"
                />
              </div>
            ) : (
              /* No cut-out yet: the newest product, framed. Same light, same
                 shadow, same float — a different composition, not a fallback
                 that looks like one. */
              <div className="float-slow shadow-float absolute inset-0 overflow-hidden rounded-lg ring-1 ring-calico-50/12">
                {image ? (
                  <Image
                    src={darkened(image, -8, 10)}
                    alt={productTitle ? `${productTitle} sofa` : 'Sofa'}
                    fill
                    priority
                    sizes="(max-width: 1024px) 100vw, 52vw"
                    placeholder="blur"
                    blurDataURL={blurDataURL(image)}
                    className="object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-calico-300/10" />
                )}
                <span
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-ink-900/50 via-transparent to-transparent"
                />
              </div>
            )}

            {/* The contact shadow, inside the pool. */}
            <span
              aria-hidden="true"
              className="contact-shadow contact-breathe bottom-[3%] left-1/2 h-[9%] w-[74%] -translate-x-1/2"
            />

            {/* What it costs, pinned to the object rather than buried in a
                caption. The one figure in the hero, and it is a real one.

                Top right on a phone, bottom right from lg. Two reasons, and
                both are about what else is on a phone screen: the WhatsApp
                button floats at the bottom right and the chip landed underneath
                it, and the sofa is bottom-aligned in its box so the top of the
                stage is the empty half. On desktop neither is true.

                It carries the product name in its label because the caption
                rail that used to name the sofa is desktop-only now. */}
          </Parallax>
        </div>
        {typeof fromPrice === 'number' && productHref && (
          <div className="relative z-raised mt-3 flex justify-start lg:mt-5 lg:justify-center">
            <HeroPriceChip
              productHref={productHref}
              productTitle={productTitle ?? null}
              fromPrice={fromPrice}
              wasPrice={wasPrice ?? null}
              madeToOrder={Boolean(madeToOrder)}
              className="glass-dark-panel hover-btn hover-btn-dark inline-flex min-h-12 max-w-full items-center gap-2 rounded-pill py-2 pl-3 pr-2.5 no-underline sm:min-h-[54px] sm:gap-2.5 sm:py-2.5 sm:pl-4 sm:pr-3"
            />
          </div>
        )}
        {/* Run 11: the three facts and the shapes, under the sofa on a phone. */}
        <div className="lg:hidden">
          <HeroFacts />
          <HeroShapes shapes={shapes} />
        </div>
        </div>
      </div>

      {/* Run 12: every shape across the full width of a laptop, one click each. */}
      <div className="relative mx-auto hidden w-full max-w-shell px-6 pb-6 lg:block">
        <HeroShapes shapes={shapes} variant="band" />
      </div>

      {/* ── The bottom edge ──────────────────────────────────────────────────
          Desktop only. On a phone this row is 53px of caption and scroll cue
          taken off the height of the sofa: the caption's job (naming the
          sofa, linking to it) is done there by the price chip above, and the
          scroll cue's job by the sliver of ember band showing beneath this
          section. */}
      <div className="relative mx-auto hidden w-full max-w-shell items-center justify-between gap-4 border-t border-calico-50/10 px-4 py-3 sm:px-6 lg:flex">
        <p className="m-0 font-data text-caption tabular-nums text-calico-300">
          {productTitle ? (
            productHref ? (
              <Link href={productHref} className="hover-link text-calico-300 no-underline">
                Shown: <span className="text-calico-50">{productTitle}</span>
              </Link>
            ) : (
              <>Shown: {productTitle}</>
            )
          ) : (
            <>New ranges arriving</>
          )}
        </p>

        <span
          aria-hidden="true"
          className="flex shrink-0 items-center gap-3 font-data text-caption uppercase tracking-widest text-calico-300"
        >
          Scroll
          <span className="cue-rail h-7" />
        </span>
      </div>
    </section>
  );
}
