'use client';
// src/components/Product/ProductPageClient.tsx
//
// The orchestrator. It owns the state the sections share — which variant is
// selected, whether the item is in the cart or on the wishlist — and nothing
// else. The page itself is six components:
//
//   Gallery      the photographs and the colour swatches
//   BuyBox       title, price, how ordering works, the choices, add to cart
//   AddToCartFab the floating add-to-cart pill, bottom left, for the whole
//                page at every width
//   ShopReviews  three reviews of the shop, under the photograph
//   Details      description, specifications, delivery, dimensions
//   Reviews      this product's own reviews and the form
//   Similar      more from the same category, and Recently viewed under it
//
// On made-to-order frames it also renders the fabric picker (FabricDialog),
// because "Build mine in this" puts the sofa in the cart and the cart is held
// here. Every add, from any of the three buttons, ends in AddedToCartDialog.
//
// This file was 1,361 lines with all six of them inlined, roughly two hundred
// inline style objects, and one <h1> rendered twice.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Phone, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { toggleWishlist } from '@/app/actions/wishlist';
import { PHONE_HREF } from '@/constants/contact';
import { DEPOSIT, fabricNeedsDeposit } from '@/constants/deposit';
import { useCart } from '@/context/CartContext';
import { trackAddToCart, trackOperationalAction, trackViewContent } from '@/utils/tracking';
import { trackJourney } from '@/utils/journey';
import type { JourneySurface } from '@/utils/journeyContract';
import { useSmartSticky } from '@/components/UI/useSmartSticky';
import ProductQuestions from './ProductQuestions';
import { useWhatsAppCTA } from '@/utils/attribution/useWhatsAppCTA';
import { colourName, variantDisplayLabel } from '@/utils/colourLabel';
import { customEnquiryMessage, photoRequestMessage, productEnquiryMessage } from '@/utils/enquiryMessage';
import { usePhoneClick } from '@/utils/attribution/usePhoneClick';
import type { DeliveryWindow } from '@/utils/delivery';
import { sale } from '@/utils/pricing';
import { accentVars } from './accent';
import { DELIVERY_STEP_HREF } from '@/utils/checkoutStep';
import AddedToCartDialog from './AddedToCartDialog';
import AddToCartFab from './AddToCartFab';
import BuyBox from './BuyBox';
import Details from './Details';
import DeliveryEstimator from './DeliveryEstimator';
import FabricChoice from './FabricChoice';
import FabricDialog from './FabricDialog';
import Gallery from './Gallery';
import ColourSwatches from './ColourSwatches';
import RecentlyViewed from './RecentlyViewed';
import Reviews from './Reviews';
import SecondaryActions from './SecondaryActions';
import ShopReviews from './ShopReviews';
import Similar from './Similar';
import WhatsAppIcon from './WhatsAppIcon';
import Modal from '@/components/UI/Modal';
import type { Fabric, FabricCollection, GalleryImage, Product, ProductVideo, Review, SimilarProduct, SizeVariant, Swatch, Variant } from './types';
import VideoStrip from '@/components/UI/VideoStrip';
import { videoPoster } from '@/utils/cloudinary';
import type { OfferTier } from '@/types/offers';
import { offerAmountFor } from '@/utils/offers/amount';
import { useOffer } from '@/components/Offer/OfferProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';

interface Props {
  product: Product;
  variants: Variant[];
  approvedReviews: Review[];
  similarProducts: SimilarProduct[];
  /** Studio and customer clips for this product. Empty for most. */
  videos?: ProductVideo[];
  categorySlug: string;
  /** The category's real name. See the note on the breadcrumb below. */
  categoryName: string;
  /** Computed on the server so the dates are in the HTML and cannot drift. */
  deliveryEstimate: DeliveryWindow;
  initialWishlistState: boolean;
  isLoggedIn: boolean;
  sizeVariants?: SizeVariant[];
  subgroupTitle?: string;
  currentSubgroup?: string | null;
  initialVariantId?: string;
  /** The whole made-to-order fabric range. Empty on stocked products. */
  fabrics?: FabricCollection[];
  /** This product's paid-offer tier, for the strip under the price. */
  offerTier?: OfferTier | null;
}

/**
 * "corner-sofas" → "Corner Sofas".
 *
 * Only reached when the category row has no name, which is the case the
 * breadcrumb used to hit every time: it printed the raw URL slug, so the trail
 * on every product page in that category read "Corner-sofas".
 */
function titleCase(value: string): string {
  return value
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\p{Ll}/gu, c => c.toUpperCase());
}

export default function ProductPageClient({
  product, variants, approvedReviews, similarProducts, videos = [],
  categorySlug, categoryName, deliveryEstimate,
  initialWishlistState, isLoggedIn,
  sizeVariants, subgroupTitle, currentSubgroup, initialVariantId,
  fabrics = [], offerTier = null,
}: Props) {
  // Run 12: tall buy box scrolls until its foot shows, then holds (useSmartSticky).
  const buyBoxPin = useRef<HTMLDivElement>(null);
  useSmartSticky(buyBoxPin);
  const { addToCart } = useCart();
  const router = useRouter();

  // ── Variant selection ────────────────────────────────────────────────────
  const materials = useMemo(
    () => [...new Set(variants.map(v => v.material || 'Standard'))],
    [variants],
  );

  const startingVariant = useMemo(
    () => (initialVariantId ? variants.find(v => v.id === initialVariantId) : undefined) ?? variants[0],
    [variants, initialVariantId],
  );

  const [selMat, setSelMat] = useState(startingVariant?.material || 'Standard');
  const [selColor, setSelColor] = useState(startingVariant?.color ?? '');

  // Someone can arrive at ?variant=… while already on the page — a swatch on a
  // card in Similar, for instance. Adjusted during render rather than in an
  // effect: an effect would paint the previous variant first and then correct
  // itself, which is a visible flash of the wrong sofa.
  const [appliedVariantId, setAppliedVariantId] = useState(initialVariantId);
  if (initialVariantId && initialVariantId !== appliedVariantId) {
    setAppliedVariantId(initialVariantId);
    const target = variants.find(v => v.id === initialVariantId);
    if (target) {
      setSelMat(target.material || 'Standard');
      setSelColor(target.color || '');
    }
  }

  const inMaterial = useMemo(
    () => variants.filter(v => (v.material || 'Standard') === selMat),
    [variants, selMat],
  );
  const selVariant = variants.find(v => (v.material || 'Standard') === selMat && v.color === selColor) ?? inMaterial[0];

  const handleMaterial = (mat: string) => {
    trackJourney('material_selected',{option_code:mat.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)}, {productId:product.id});
    setSelMat(mat);
    const cols = variants.filter(v => (v.material || 'Standard') === mat);
    if (!cols.find(v => v.color === selColor)) setSelColor(cols[0]?.color ?? '');
  };

  // ── The accent ───────────────────────────────────────────────────────────
  // Six custom properties on this one wrapper. The page ground stays Calico;
  // the variant colour reaches swatches, rings and the trust row and stops
  // there. See accent.ts for what the whole-page tint used to do.
  const accent = accentVars(selVariant?.color_hex);

  // ── Subgroups ────────────────────────────────────────────────────────────
  const subgroups = useMemo(
    () => [...new Set((sizeVariants ?? []).map(sv => sv.subgroup_label).filter(Boolean) as string[])],
    [sizeVariants],
  );

  // Sizes shown are only those available in the currently selected style, so
  // the customer can never land on a size/style combination that doesn't exist.
  const sizes = useMemo(() => {
    if (!sizeVariants) return [];
    if (subgroups.length < 2) return sizeVariants;
    return sizeVariants.filter(sv => sv.subgroup_label === currentSubgroup);
  }, [sizeVariants, subgroups, currentSubgroup]);

  const currentSizeLabel = useMemo(
    () => (sizeVariants ?? []).find(sv => sv.slug === product.slug)?.size_label,
    [sizeVariants, product.slug],
  );

  // Switching style keeps the customer on the same size where that combination
  // exists, otherwise falls back to the cheapest size in the chosen style.
  const hrefForSubgroup = useCallback((sub: string) => {
    const inSub = (sizeVariants ?? []).filter(sv => sv.subgroup_label === sub);
    return (inSub.find(sv => sv.size_label === currentSizeLabel) ?? inSub[0])?.href;
  }, [sizeVariants, currentSizeLabel]);

  // ── Gallery inputs ───────────────────────────────────────────────────────
  //
  // Every product reads its variant rows the same way: they are real choices.
  // Black leather or Grey fabric on a recliner is what turns up on the van,
  // and so is Tan Faux Leather on an Oakland. The swatches choose, and the
  // gallery leads with the chosen colour's photograph.
  //
  // From 2026-09-18 to 2026-10-30 a made-to-order frame treated its variants
  // as photographs only - every colourway in one strip, no swatches - and the
  // 70-fabric picker was the only way to buy one. Muaz reversed that: some
  // frames are shot in colours the library does not carry (the Oakland in Tan
  // Faux Leather, the Bishop in Truffle Tokyo) and the workshop makes those
  // too. So the colour in the photograph is selected and buyable, exactly as
  // on a recliner, and the fabric range is the "or" under it - see
  // FabricChoice.
  const swatches = useMemo<Swatch[]>(() => {
    const seen = new Set<string>();
    const out: Swatch[] = [];
    for (const v of inMaterial) {
      const key = v.color ?? '';
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ id: v.id, color: key, hex: v.color_hex, image: v.image_url, label: colourName(v.color, v.material) });
    }
    return out;
  }, [inMaterial]);

  const images = useMemo<GalleryImage[]>(() => {
    const seen = new Set<string>();
    const out: GalleryImage[] = [];
    const push = (src: string | null | undefined) => {
      if (src && !seen.has(src)) { out.push({ src }); seen.add(src); }
    };

    // The selected variant's own photograph leads.
    push(selVariant?.image_url || inMaterial[0]?.image_url);

    for (const url of product.gallery_images ?? []) push(url);

    // Studio clips last, behind their first frame. After the photographs
    // because the photographs are what the card promised and what the view
    // transition lands on; the clip is the extra.
    for (const v of videos) {
      if (v.kind === 'studio' && !seen.has(v.url)) {
        out.push({ src: videoPoster(v.url), video: v.url });
        seen.add(v.url);
      }
    }
    return out;
  }, [selVariant, inMaterial, product.gallery_images, videos]);

  const customerVideos = useMemo(
    () => videos.filter(v => v.kind === 'customer'),
    [videos],
  );

  // ── Specs ────────────────────────────────────────────────────────────────
  const specs = useMemo<Record<string, string>>(() => {
    if (!product.specifications) return {};
    if (typeof product.specifications === 'string') {
      try { return JSON.parse(product.specifications); } catch { return {}; }
    }
    return product.specifications;
  }, [product.specifications]);

  const dimensions = (specs.dimensions ?? specs.Dimensions ?? '').trim();
  // The variant adjustment lands on BOTH figures, so a colourway that costs
  // £40 more is still the same percentage off — see utils/pricing.ts.
  const { price, wasPrice } = sale(product.base_price, product.was_price, selVariant?.price_adjustment ?? 0);

  const reviewCount = approvedReviews.length;
  const averageRating = reviewCount
    ? approvedReviews.reduce((s, r) => s + r.rating, 0) / reviewCount
    : 0;

  // ── ViewContent ──────────────────────────────────────────────────────────
  // Fired per variant, because the variant id is what the Merchant feed
  // publishes and therefore what a dynamic ad can retarget. The ref guard
  // exists because React runs effects twice under StrictMode in development.
  const lastViewed = useRef<string | null>(null);
  const lastMeasuredPrice=useRef<number|null>(null);
  useEffect(() => {
    if (!selVariant || lastViewed.current === selVariant.id) return;
    if(lastViewed.current) trackJourney('variant_changed',{price},{productId:product.id,variantId:selVariant.id});
    if(lastMeasuredPrice.current!==null && lastMeasuredPrice.current!==price) trackJourney('price_changed',{price},{productId:product.id,variantId:selVariant.id});
    lastMeasuredPrice.current=price;
    lastViewed.current = selVariant.id;
    trackViewContent({ productId: product.id, variantId: selVariant.id, title: product.title, price, quantity: 1 });
  }, [selVariant, price, product.id, product.title]);

  // ── Fabric, on made-to-order frames ──────────────────────────────────────
  //
  // Optional since 2026-10-30. With none chosen the sofa goes in the cart in
  // the colour photographed, like a recliner; a fabric from the range, once
  // chosen, replaces that colour on the basket line. Held here because the
  // basket line needs it.
  //
  // A line with a fabric is personalised and loses the 14-day right; a line
  // in the photographed colour keeps it. The checkout decides that per line -
  // see utils/cancellationRights.ts - so nothing here has to.
  const madeToOrder = Boolean(product.custom_made) && fabrics.length > 0;
  const [fabric, setFabric] = useState<Fabric | null>(null);
  const [fabricOpen, setFabricOpen] = useState(false);

  // Opened, whether they looked at a fabric at all, and whether they left
  // without choosing. The trigger is always the fabric card now; the
  // 'add_to_cart' step in older rows is from when the cart button opened it.
  const fabricLooked = useRef(false);
  const openFabrics = useCallback((trigger: 'add_to_cart' | 'fabric_card') => {
    fabricLooked.current = false;
    setFabricOpen(true);
    trackOperationalAction('pdp_fabric_picker_opened', {
      productId: product.id,
      variantId: selVariant?.id,
      metadata: { step: trigger },
    });
  }, [product.id, selVariant?.id]);

  const onViewFabric = useCallback((viewed: Fabric) => {
    trackJourney('fabric_viewed', { option_code: viewed.code }, { productId: product.id });
    if (fabricLooked.current) return;
    fabricLooked.current = true;
    trackOperationalAction('pdp_fabric_viewed', {
      productId: product.id,
      metadata: { value: viewed.collectionName },
    });
  }, [product.id]);

  const closeFabrics = useCallback(() => {
    setFabricOpen(false);
    trackOperationalAction('pdp_fabric_picker_closed', {
      productId: product.id,
      metadata: { step: 'without_choice', value: fabricLooked.current ? 'looked' : 'did_not_look' },
    });
  }, [product.id]);

  // ── Cart ─────────────────────────────────────────────────────────────────
  const [added, setAdded] = useState(false);
  // The line just added, for the "Buy this now / Continue shopping" dialog.
  const [justAdded, setJustAdded] = useState<{ choice: string; deposit: boolean } | null>(null);

  // The one place a line goes into the cart. Both add-to-cart buttons and the
  // fabric picker's "Build mine in this" come through here, so the line, the
  // dialog and the AddToCart event are the same whichever was pressed. Takes
  // the fabric as an argument rather than reading state because the picker
  // has just chosen it, and the state will not have caught up yet.
  const addLine = useCallback((inFabric: Fabric | null, surface: JourneySurface = 'primary') => {
    if (!selVariant) { trackJourney('cart_update_failed', {surface, outcome:'missing_variant'}, {productId:product.id}); return false; }

    const choice = inFabric
      ? `${inFabric.collectionName} ${inFabric.name}`
      : variantDisplayLabel(selVariant.color, selVariant.material);
    addToCart({
      variant_id: selVariant.id,
      quantity: 1,
      price,
      title: product.title,
      color: choice,
      image_url: images[0]?.src || '/placeholder.svg',
      fabric_id: inFabric?.id ?? null,
      fabric_label: inFabric ? `${inFabric.collectionName} ${inFabric.name}` : null,
      fabric_code: inFabric?.code ?? null,
      fabric_swatch: inFabric?.image ?? null,
      href: `/shop/${categorySlug}/${product.slug}`,
    }, surface);
    // Fired here rather than inside the cart reducer: the reducer runs inside a
    // setState updater, which React may invoke more than once.
    trackAddToCart({ productId: product.id, variantId: selVariant.id, title: product.title, price, quantity: 1 });
    setAdded(true);
    setJustAdded({ choice, deposit: fabricNeedsDeposit(inFabric?.code) });
    setTimeout(() => setAdded(false), 2000);
    return true;
  }, [selVariant, price, product.id, product.title, product.slug, categorySlug, images, addToCart]);

  // The buy box's button and the floating pill. On a made-to-order frame with
  // no fabric chosen, the sofa goes in the colour photographed.
  const handleAdd = useCallback((surface: JourneySurface = 'primary') => {
    trackJourney('cta_click', { surface }, {productId:product.id, variantId:selVariant?.id});
    addLine(fabric, surface);
  }, [fabric, addLine, product.id, selVariant?.id]);

  // "Build mine in this", from inside the picker: the sofa goes into the cart
  // in that fabric, the picker closes, and the same dialog as the cart
  // buttons asks whether to buy now or keep looking.
  const handleBuild = useCallback((chosen: Fabric) => {
    trackJourney('fabric_selected', {option_code:chosen.code, surface:'fabric_picker'}, {productId:product.id,variantId:selVariant?.id});
    setFabric(chosen);
    setFabricOpen(false);
    addLine(chosen, 'fabric_picker');
  }, [addLine, product.id, selVariant?.id]);

  // A swatch is the colour in the photograph, so tapping one drops any fabric
  // from the range: the two are alternatives, never both.
  const handleColour = useCallback((colour: string) => {
    setSelColor(colour);
    setFabric(null);
    trackJourney('colour_selected', {option_code:colour.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,40)}, {productId:product.id});
  }, [product.id]);

  const variantLabel = variantDisplayLabel(selVariant?.color, selVariant?.material);

  // ── Wishlist ─────────────────────────────────────────────────────────────
  const [inWishlist, setInWishlist] = useState(initialWishlistState);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  const handleWishlist = useCallback(async () => {
    setWishlistBusy(true);
    const result = await toggleWishlist(product.id);
    if (result.success) {
      setInWishlist(result.isWishlisted ?? false);
      toast.success(result.isWishlisted ? 'Added to wishlist' : 'Removed from wishlist');
    } else {
      toast.error(result.error || 'You must be logged in to modify your wishlist.');
    }
    setWishlistBusy(false);
  }, [product.id]);

  // ── Enquiry links ────────────────────────────────────────────────────────
  // Each mints its own UKSS-WA-... reference before the visitor leaves for
  // WhatsApp - see utils/attribution/useWhatsAppCTA.ts - so a conversation
  // that becomes a sale can be linked back to this exact product/variant.
  //
  // While the visitor's offer window is open and this sofa qualifies, each one
  // also carries the offer and its deadline, so the chat says what the
  // customer was promised and until when.
  const offerWindow = useOffer();
  const { tierAmounts, offerMinPrice } = useShopSettings();
  // Nothing under the floor in Admin -> Settings carries the offer, so the
  // WhatsApp message must not promise one on it either.
  const offerAmount = offerAmountFor(offerTier, price, tierAmounts, offerMinPrice);
  const offerHold = offerWindow.active && offerWindow.expiresAt && offerAmount > 0
    ? { amount: offerAmount, expiresAt: offerWindow.expiresAt }
    : null;

  const agentCta = useWhatsAppCTA({
    message: productEnquiryMessage(product.title, price, offerHold),
    pageContext: 'product_agent',
    productId: product.id,
    variantId: selVariant?.id,
    productName: product.title,
  });

  // Structured so a made-to-order enquiry arrives with the answers already
  // prompted, rather than as an open-ended message.
  const customEnquiryCta = useWhatsAppCTA({
    message: customEnquiryMessage(product.title, price, offerHold),
    pageContext: 'product_custom_enquiry',
    productId: product.id,
    variantId: selVariant?.id,
    productName: product.title,
  });

  // The button on the photograph. Its own page context, so the enquiries it
  // starts can be counted apart from the floating button's.
  const photoRequestCta = useWhatsAppCTA({
    message: photoRequestMessage(product.title, price, offerHold),
    pageContext: 'product_photo_request',
    productId: product.id,
    variantId: selVariant?.id,
    productName: product.title,
  });

  const [showCustomSize, setShowCustomSize] = useState(false);
  const openCustomSize = useCallback(() => {
    setShowCustomSize(true);
    trackOperationalAction('pdp_custom_size_opened', { productId: product.id });
  }, [product.id]);

  // Which size or style they tried. A pill is a link to another product, so
  // this is recorded against the page they are leaving.
  const onPickOption = useCallback((kind: 'size' | 'style', label: string) => {
    trackOperationalAction(kind === 'size' ? 'pdp_size_selected' : 'pdp_style_selected', {
      productId: product.id,
      metadata: { value: label.slice(0, 160) },
    });
  }, [product.id]);

  // ── The floating add-to-cart ─────────────────────────────────────────────
  //
  // On screen for the whole page, at every width (Muaz, 2026-10-26). On a
  // phone it used to wait until the price had scrolled off the top, because
  // at 375x812 it once sat over a price drawn at 745px; since the 10 Oct pass
  // the price draws well above the pill, so that reason has gone. It no longer
  // steps aside while the buy box's own button is on screen either - two
  // buttons that do the same thing is a repeat, not a clash.
  //
  // What is left of the observer records the first time the buy box's own
  // button comes into view: how many visitors read that far down at all.
  useEffect(() => {
    const addEl = document.querySelector('[data-pdp-add]');
    if (!addEl || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        trackOperationalAction('pdp_add_button_seen', { productId: product.id });
        observer.disconnect();
      }
    });
    observer.observe(addEl);
    return () => observer.disconnect();
  }, [product.id]);

  const crumbCategory = titleCase(categoryName || categorySlug);

  return (
    <>
      {/* A div, not a <main>: the root layout already renders one, and two
          main landmarks in a document is invalid and leaves a screen reader
          with two "main" regions to choose between. */}
      <div className="grad-calico grain-light relative bg-calico-50" style={accent}>
        {/* Exposes the live product + selected variant to the global fixed
            WhatsApp button. The marker is hidden and carries no user-visible
            content; React updates its data attributes whenever the variant
            changes, and WhatsAppFab observes those updates. */}
        <span
          hidden
          data-whatsapp-product-context
          data-product-id={product.id}
          data-variant-id={selVariant?.id ?? ''}
          data-product-name={product.title}
          // The floating button reads the price from here, so its enquiry
          // says the same thing as the buy box's.
          data-product-price={String(price)}
          // And the offer this sofa carries, so its enquiry can quote the
          // same figure and deadline. 0 when the sofa has none.
          data-offer-amount={String(offerAmount)}
        />
        {/* ── Breadcrumb ───────────────────────────────────────────────────
            The category link used to print the URL slug with its first letter
            capitalised, so it read "Corner-sofas". It carries the category's
            real name now, resolved on the server.

            One line that scrolls, not four items that wrap. With a long
            product title at the end this was wrapping to two rows on a 375px
            phone — 58px of trail above the photograph, on the one screen where
            every pixel belongs to the sofa. The scroll is hidden and the fade
            at the right edge is what says it continues. */}
        <div
          className="relative mx-auto max-w-shell pt-3"
          style={{ ['--fade-from' as string]: 'var(--color-calico-50)' }}
        >
        <nav
          aria-label="Breadcrumb"
          className="no-scrollbar overflow-x-auto px-4 sm:px-6"
        >
          <ol className="m-0 flex list-none flex-nowrap items-center gap-2 whitespace-nowrap p-0">
            {[
              { href: '/', label: 'Home' },
              { href: '/shop/all', label: 'Shop' },
              { href: `/shop/${encodeURIComponent(categorySlug)}`, label: crumbCategory },
            ].map(({ href, label }, i) => (
              <li key={href} className="flex items-center gap-2">
                {i > 0 && <ChevronRight aria-hidden="true" className="h-3 w-3 text-ink-400" />}
                <Link href={href} className="hover-link text-caption text-ink-500 no-underline">{label}</Link>
              </li>
            ))}
            <li className="flex items-center gap-2 pr-6">
              <ChevronRight aria-hidden="true" className="h-3 w-3 shrink-0 text-ink-400" />
              <span aria-current="page" className="text-caption font-semibold text-[var(--pdp-accent-text)]">
                {product.title}
              </span>
            </li>
          </ol>
        </nav>
          {/* Outside the scroller, so it stays pinned to the right edge
              instead of travelling with the trail it is fading. */}
          <span aria-hidden="true" className="rail-fade rail-fade-end" />
        </div>

        {/* ── Hero ──────────────────────────────────────────────────────────
            Two grid items, placed by `order` rather than by being rendered
            twice. On a phone this stacks gallery → swatches → buy box, which
            is the reading order the page needs; at md the same two items sit
            side by side and the gallery pins. The <h1> lives in the buy box
            and is rendered exactly once at both widths. */}
        <div className="mx-auto grid max-w-shell grid-cols-1 items-start gap-x-10 gap-y-5 px-4 pb-6 pt-3 sm:px-6 md:grid-cols-2 md:items-stretch md:gap-y-8 md:pb-6 md:pt-4">
          <div className="order-1 md:col-start-1 md:row-start-1">
            <Gallery
              productId={product.id}
              title={product.title}
              images={images}
              swatches={swatches}
              // With a fabric chosen from the range no swatch is selected:
              // the sofa is no longer being built in the photographed colour.
              selectedColor={fabric ? '' : selColor}
              onSelectColor={handleColour}
              material={selMat === 'Standard' ? '' : selMat}
              photoRequest={photoRequestCta}
              // Made-to-order: the one photographed colour still shows as a
              // selected swatch, named in full ("Tan Faux Leather"), with
              // the fabric range as the alternative right under it.
              showSingleSwatch={madeToOrder}
              swatchCaption={madeToOrder
                ? (fabric ? `${fabric.collectionName} ${fabric.name}` : variantLabel)
                : undefined}
              hideSwatches
            />
          </div>

          {/* The buy box pins. Two things make that work, and both are in
              the markup rather than in a comment somewhere else:

              The grid item spans both desktop rows and is left to STRETCH, so
              its area is as tall as the whole left column. The inner div is
              what is sticky, and it travels inside that area — an item sized
              to its own content would have nowhere to go, which is exactly why
              this did nothing when it was one div.

              And nothing follows the buy box in this column. A sibling after a
              sticky element scrolls over it from the instant it pins; the
              made-to-order and WhatsApp blocks are in the left column now. */}
          <div className="order-2 md:col-start-2 md:row-start-1 md:row-span-5">
            <div ref={buyBoxPin} className="md:sticky md:top-[76px] md:transition-[top] md:duration-300 md:ease-out">
              <BuyBox
                product={product}
                price={price}
                wasPrice={wasPrice}
                reviewCount={reviewCount}
                averageRating={averageRating}
                estimate={deliveryEstimate}
                categorySlug={categorySlug}
                subgroups={subgroups}
                subgroupTitle={subgroupTitle || 'Style'}
                currentSubgroup={currentSubgroup}
                hrefForSubgroup={hrefForSubgroup}
                sizes={sizes}
                onCustomSize={openCustomSize}
                onPickOption={onPickOption}
                materials={materials}
                selectedMaterial={selMat}
                onSelectMaterial={mat => { handleMaterial(mat); setFabric(null); }}
                offerTier={offerTier}
                offerAmount={offerWindow.active ? offerAmount : 0}
                colourSlot={
                  <>
                    <ColourSwatches
                      swatches={swatches}
                      selected={fabric ? '' : selColor}
                      onSelect={handleColour}
                      onPreview={() => {}}
                      showSingle={madeToOrder}
                      caption={madeToOrder ? (fabric ? `${fabric.collectionName} ${fabric.name}` : variantLabel) : undefined}
                    />
                    {madeToOrder && (
                      <FabricChoice
                        collections={fabrics}
                        selected={fabric}
                        onOpen={() => openFabrics('fabric_card')}
                        onClear={() => setFabric(null)}
                      />
                    )}
                  </>
                }
                added={added}
                onAdd={() => handleAdd('primary')}
                inWishlist={inWishlist}
                wishlistBusy={wishlistBusy}
                onWishlist={handleWishlist}
              />
            </div>
          </div>

          {/* Run 28: "when would it come, and does it cost anything?" is the next
              question after the price, so the postcode check follows the buy box
              on a phone. It was below the reviews, five screens down. */}
          <div className="order-3 md:col-start-1 md:row-start-2">
            <DeliveryEstimator />
          </div>

          {/* Under the photograph on desktop, after the buy box on a phone —
              which is the reading order either way, because on one column
              `order` puts it third. */}
          <div className="order-4 md:col-start-1 md:row-start-3">
            <SecondaryActions
              customMade={Boolean(product.custom_made)}
              customEnquiryCta={customEnquiryCta}
              agentCta={agentCta}
            />
          </div>

          {/* Three reviews of the shop and a link to all of them, under the
              photograph on desktop and after the agent and postcode blocks on
              a phone. */}
          <div className="order-5 md:col-start-1 md:row-start-4">
            <ShopReviews />
          </div>

          {/* The accordion is what gives the pin its travel. The buy box is
              877px tall and the photograph is 643px, so without something
              below it the left column is the SHORTER one and a sticky buy box
              has nowhere to go — which is exactly what happened the first time
              this was built. Details here makes the left column ~1,265px and
              the pin real. */}
          <div className="order-6 md:col-start-1 md:row-start-5">
            <Details
              description={product.description || ''}
              specs={specs}
              dimensions={dimensions}
            />
            {/* Run 12: the buyer's questions about this sofa (Heartwell idea). */}
            <ProductQuestions
              title={product.title}
              dimensions={dimensions || undefined}
              covering={(fabric ? `${fabric.collectionName} ${fabric.name}` : variantLabel) || undefined}
              madeToOrder={madeToOrder}
            />
          </div>
        </div>

        <div className="relative mx-auto max-w-shell px-4 pb-6 sm:px-6 lg:pb-6">
          {/* Clips customers sent us of this sofa in their homes. Above the
              written reviews because a room with the sofa in it answers
              "what does it actually look like" faster than a paragraph. */}
          <VideoStrip
            videos={customerVideos}
            eyebrow="In customers' homes"
            heading="Delivered and in place."
            emphasise="place."
            fallbackTitle={`${product.title} in a customer's home`}
            className="mb-12 lg:mb-16"
          />
          <Reviews productId={product.id} reviews={approvedReviews} isLoggedIn={isLoggedIn} />
        </div>

        {/* Both rows run the full width on Calico 100. The change of ground is
            what separates them from the product detail above — no rule needed,
            and nothing to line up when one of the two is absent. */}
        <Similar products={similarProducts} categorySlug={categorySlug} categoryName={crumbCategory} />
        <RecentlyViewed
          id={product.id}
          title={product.title}
          href={`/shop/${categorySlug}/${product.slug}`}
          image={images[0]?.src ?? null}
          price={price}
          wasPrice={wasPrice}
        />
      </div>

      {/* Bottom left, opposite the WhatsApp pill, for the whole page. The
          same handler as the buy box's button. */}
      <AddToCartFab
        price={price}
        added={added}
        onAdd={() => handleAdd('sticky')}
        title={product.title}
        offerAmount={offerWindow.active ? offerAmount : 0}
        whatsapp={agentCta}
        image={images[0]?.src ?? null}
        detail={(fabric ? `${fabric.collectionName} ${fabric.name}` : variantLabel) || undefined}
      />

      {justAdded !== null && (
        <AddedToCartDialog
          title={product.title}
          choice={justAdded.choice}
          deposit={justAdded.deposit}
          price={price}
          offerAmount={offerWindow.active ? offerAmount : 0}
          image={images[0]?.src || '/placeholder.svg'}
          onBuyNow={() => { setJustAdded(null); router.push(DELIVERY_STEP_HREF); }}
          onContinue={() => setJustAdded(null)}
        />
      )}

      {madeToOrder && fabricOpen && (
        <FabricDialog
          collections={fabrics}
          selectedId={fabric?.id ?? null}
          productSlug={product.slug}
          onBuild={handleBuild}
          onClose={closeFabrics}
          onViewFabric={onViewFabric}
        />
      )}

      {showCustomSize && (
        <CustomSizeModal
          title={product.title}
          accent={accent}
          onClose={() => setShowCustomSize(false)}
        />
      )}
    </>
  );
}

// ─── Custom size ─────────────────────────────────────────────────────────────
//
// The shell — role, aria-modal, Escape, the Tab trap, the scroll lock and the
// focus handover — is the shared Modal now. This panel had the scroll lock and
// Escape and neither of the last two, so Tab walked out of it and into the
// page behind, which is still there, just invisible.
function CustomSizeModal({ title, accent, onClose }: {
  title: string; accent: React.CSSProperties; onClose: () => void;
}) {
  const configCta = useWhatsAppCTA({
    message: `Hi, I'm interested in a custom configuration for the ${title}. Can you help me out?`,
    pageContext: 'product_custom_size_modal',
    productName: title,
  });
  const onPhoneClick = usePhoneClick();

  return (
    <Modal
      title="Custom configuration"
      onClose={onClose}
      size="sm"
      style={accent}
      icon={<Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--pdp-accent-text)]" />}
    >
      <div className="text-center">
        <p className="m-0 font-display text-h3 font-semibold text-ink-900">Need more seats?</p>
        <p className="m-0 mt-2 text-body-sm leading-relaxed text-ink-500">
          Want a different number of seats, or a layout that isn&apos;t listed? Talk to us and
          we&apos;ll build it around your room. It is usually cheaper than adding pieces one by one.
        </p>
        <p className="m-0 mt-3 text-caption leading-relaxed text-ink-500">
          {DEPOSIT.custom}
        </p>

        <div className="mt-5 flex flex-col gap-3">
          <a
            href={configCta.href}
            onClick={configCta.onClick}
            target="_blank"
            rel="noopener noreferrer"
            className="hover-btn flex h-12 items-center justify-center gap-2 rounded-sm bg-whatsapp text-body-sm font-semibold text-calico-50 no-underline"
          >
            <WhatsAppIcon className="h-5 w-5" />
            Chat on WhatsApp
          </a>
          <a
            href={PHONE_HREF}
            onClick={onPhoneClick}
            className="hover-btn hover-btn-dark flex h-12 items-center justify-center gap-2 rounded-sm bg-ink-900 text-body-sm font-semibold text-calico-50 no-underline"
          >
            <Phone aria-hidden="true" className="h-4 w-4" />
            Call us directly
          </a>
        </div>
      </div>
    </Modal>
  );
}
