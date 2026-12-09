// src/app/layout.tsx
import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'
import { Geist, Geist_Mono, Fraunces } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/context/CartContext";
import MainLayoutWrapper from "@/components/Layout/MainLayoutWrapper";
import { getNavCategories } from '@/utils/navigation';
import { getShopSettings } from '@/utils/shopSettingsServer';
import { ShopSettingsProvider } from '@/components/ShopSettingsProvider';
import { Toaster } from "react-hot-toast";
import CookieConsent from '@/components/UI/CookieConsent';
import AnalyticsRedaction from '@/components/UI/AnalyticsRedaction';
import TrackingScripts from '@/components/UI/TrackingScripts';
import { TRACKING_MODE_META } from '@/utils/trackingEnv';
import AttributionBoot from '@/components/UI/AttributionBoot';
import JourneyAnalytics from '@/components/UI/JourneyAnalytics';
import { META_DESCRIPTION } from '@/constants/promises';
import { localBusinessSchema, jsonLd } from '@/utils/schema';
import { METADATA_BASE } from '@/constants/site';
import { ogImage } from '@/utils/socialImage';
import { CONSENT_DEFAULT_SNIPPET } from '@/utils/consentMode';
import { ANALYTICS_REDACTION_SNIPPET } from '@/utils/redactUrl';
import { PALETTE } from '@/constants/palette';
import { OfferProvider } from '@/components/Offer/OfferProvider';
import { OfferEligibilityProvider } from '@/components/Offer/CardOffer';
import { getOfferEligibility } from '@/utils/offers/eligibilityServer';
import OfferBoot from '@/components/Offer/OfferBoot';
import VersionGuard from '@/components/Layout/VersionGuard';
import OfferPrompt from '@/components/Offer/OfferPrompt';
import LocalReviewGuard from '@/components/UI/LocalReviewGuard';


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  // Stated rather than inherited. next/font already defaults to swap, but the
  // other two faces below say so explicitly and a reader should not have to
  // know the default to know what the body font does while it loads.
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  // Run 16 CLS fix. The generated fallback was Arial scaled to 134.59%, which
  // matches Geist Mono's AVERAGE width but not its fixed 0.6em advance: the
  // hero badge measured 433px in the fallback against 352px in Geist Mono, so
  // it wrapped to two lines on a 390-430px phone and snapped back to one when
  // the font arrived, moving the whole hero (lab CLS 0.15). Courier New and
  // Menlo are true monospace faces on the same 0.6em grid: the badge measures
  // 352px in Courier New, identical to Geist Mono, so nothing reflows.
  adjustFontFallback: false,
  fallback: ["Courier New", "Menlo", "ui-monospace", "monospace"],
});

// Fraunces replaces Playfair Display. Loaded as a variable font so the whole
// 300-700 range is one file, with the optical size axis exposed - which is the
// point of choosing it: at display sizes the letterforms tighten and sharpen,
// and at 20px they stay open enough to read. Playfair had no such axis, which
// is why it fell apart at the 13px it was being set at on cards.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
});

/**
 * The no-JavaScript guard for src/components/Motion.
 *
 * Framer writes each primitive's hidden `initial` state into the server HTML,
 * so a visitor whose JavaScript never arrives would otherwise be looking at a
 * page of invisible content. This forces every animated element back to its
 * finished state. It can only live in a <noscript> block: a rule that must
 * apply exactly when scripting is off cannot be written in a stylesheet that
 * always loads.
 */
const MOTION_NOSCRIPT_GUARD = `
[data-motion] {
  opacity: 1 !important;
  transform: none !important;
  filter: none !important;
  animation: none !important;
  clip-path: none !important;
}
[data-motion="curtain"], [data-motion="image-reveal"] { display: none !important; }
[data-accordion-panel] { grid-template-rows: 1fr !important; }
[data-accordion-panel] > * { visibility: visible !important; }
`

/**
 * Decides whether the brand entrance plays, BEFORE the first paint.
 *
 * It has to run here, as a blocking inline script in <head>, rather than in a
 * component. A React effect fires after paint, which means the hero would be
 * visible for a frame and then be covered — a flash, and a worse one than no
 * entrance at all. Adding the class before the body paints means the curtain
 * is simply there from the first frame.
 *
 * Four conditions, all of which must hold, and every one of them fails safe:
 * homepage only, not seen this session, motion allowed, storage reachable. If
 * any check throws — Safari private mode makes sessionStorage throw rather
 * than return null — the catch swallows it and the entrance does not play.
 */
const ENTRANCE_GATE = `
try {
  if (
    location.pathname === '/' &&
    !sessionStorage.getItem('uks-entrance') &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    document.documentElement.classList.add('entrance');
    sessionStorage.setItem('uks-entrance', '1');
    setTimeout(function () {
      document.documentElement.classList.remove('entrance');
    }, 1000);
  }
} catch (e) {}
`

export const metadata: Metadata = {
  metadataBase: new URL(METADATA_BASE),
  title: {
    // Pages set a bare title and this appends the brand, so no page has to
    // repeat the suffix and none can silently inherit the homepage title.
    template: '%s | UK Sofa Shop',
    default: 'UK Sofa Shop | Sofas with Cash on Delivery',
  },
  description: META_DESCRIPTION,
  // Next serves the manifest.ts route at /manifest.webmanifest; '/manifest.json'
  // was a 404, so no browser ever read it.
  manifest: '/manifest.webmanifest',
  // The header's sofa mark on ember, at every size a browser asks for. The
  // .ico is what most browsers request at /favicon.ico without being told -
  // it was a 404 that served the full not-found page (115 KB) to every
  // visitor. The Apple icon is the 180px square iOS wants for a home-screen
  // bookmark; iOS rounds its corners itself.
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192x192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
  },
  keywords: "sofa UK, corner sofa, fabric sofa, recliner sofa, cash on delivery sofas, custom fabric sofa",
  openGraph: {
    type: 'website',
    locale: 'en_GB',
    siteName: 'UK Sofa Shop',
    url: '/',
    title: "UK Sofa Shop | Sofas with Cash on Delivery",
    description: "Sofas delivered free to most of the UK, and you pay only when they arrive.",
    // Dimensions and type declared so a scraper can size the card before it
    // has fetched the file - that is what gets a large preview in WhatsApp
    // rather than a thumbnail, or nothing at all.
    images: [ogImage('/og-image.jpg', 'UK Sofa Shop')],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'UK Sofa Shop | Sofas with Cash on Delivery',
    description: 'Sofas delivered free to most of the UK, and you pay only when they arrive.',
    images: ['/og-image.jpg'],
  },
  appleWebApp: {
    capable: true,
    title: 'UK Sofa Shop',
    statusBarStyle: 'black-translucent', // Makes the iOS status bar blend in
  },
};

export const viewport: Viewport = {
  themeColor: PALETTE.ember500,
  width: 'device-width',
  initialScale: 1,
  // No maximumScale or userScalable: false. Blocking pinch-zoom fails
  // WCAG 1.4.4 and is flagged by Lighthouse. It was there to stop iOS zooming
  // when an input is focused, but globals.css already prevents that the
  // correct way, with font-size: 16px on form fields - so the accessibility
  // cost was being paid for a problem that was already solved.
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Fetched here so the header and the footer render WITH their category links
  // rather than filling them in after a client round trip. It also keeps
  // @supabase/supabase-js out of the storefront bundle entirely - see
  // src/utils/navigation.ts for what that was costing.
  const navCategories = await getNavCategories();
  // The figures checkout charges (Admin -> Settings), so every page shows
  // what the database will charge. See src/utils/shopSettings.ts.
  const shopSettings = await getShopSettings();
  const offerEligibility = await getOfferEligibility();

  // The assistant only exists when there is a key to answer with. Decided
  // here, on the server, so a deploy without the key simply has no "Ask us"
  // pill rather than a pill that opens onto an error.
  const chatEnabled = Boolean(process.env.ANTHROPIC_API_KEY);

  return (
    // The three next/font variables go on <html>, not <body>.
    //
    // tokens.css builds --font-display / --font-body / --font-data on :root,
    // and each one references a next/font variable. A custom property whose
    // value contains an unresolvable var() is invalid at computed-value time —
    // so with the font classes on <body>, --font-fraunces did not exist where
    // --font-display was declared, --font-display resolved to nothing, and
    // every heading on the site silently fell back to inherited Geist. The
    // fonts were downloading; nothing was using them.
    //
    // suppressHydrationWarning, on <html> only: the pre-paint script in <head>
    // adds `.entrance` to this element before React hydrates, which is the
    // whole point of it — the curtain has to be decided before the first
    // paint. React then sees a class it did not render and logged a hydration
    // mismatch on every homepage load. The class is deliberate and survives;
    // only the warning was noise. Nothing inside <html> is affected.
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <head>
        {/* Google Consent Mode v2 defaults. MUST be the first script in the
            document: a consent default that arrives after gtag.js has loaded
            is too late, and the visitor is measured under whatever state
            Google assumed in the meantime. Plain inline <script> rather than
            next/script so the position is guaranteed rather than scheduled. */}
        <script dangerouslySetInnerHTML={{ __html: CONSENT_DEFAULT_SNIPPET }} />
        {/* Keeps order uuids, review tokens and postcodes out of what the tags
            report as the page. MUST be here, before gtag.js: gtag('set') only
            governs events queued after it, so a redaction that lands after the
            first config has already sent the real URL. See utils/redactUrl.ts. */}
        <script dangerouslySetInnerHTML={{ __html: ANALYTICS_REDACTION_SNIPPET }} />
        <script dangerouslySetInnerHTML={{ __html: ENTRANCE_GATE }} />
        {/* Admin -> Meta's tracking mode (admin upgrade N2), read by
            utils/trackingEnv.ts: the ad tags load only on Live. */}
        <meta name={TRACKING_MODE_META} content={shopSettings.trackingMode} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd(localBusinessSchema()) }}
        />
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: MOTION_NOSCRIPT_GUARD }} />
        </noscript>
      </head>
      <body className="antialiased bg-calico-50 flex flex-col min-h-screen">
        <ShopSettingsProvider value={shopSettings}>
        <CartProvider>
          <OfferProvider>
          <OfferEligibilityProvider value={offerEligibility}>
          {/* ── Toasts ─────────────────────────────────────────────────────
              On the tokens: Ink 900 with Calico 50 copy and an ember rule down
              the leading edge, sage where something succeeded and rust where it
              did not. Bottom centre rather than bottom right, so it never lands
              on the WhatsApp or add-to-cart buttons in the corners. */}
          <Toaster
            position="bottom-center"
            containerStyle={{ bottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
            toastOptions={{
              duration: 3000,
              style: {
                background: 'var(--color-ink-900)',
                color: 'var(--color-calico-50)',
                borderRadius: 'var(--radius-sm)',
                borderLeft: '3px solid var(--color-ember-500)',
                boxShadow: 'var(--shadow-e3)',
                fontSize: 'var(--text-body-sm)',
                maxWidth: 420,
                padding: '12px 16px',
              },
              success: {
                style: { borderLeftColor: 'var(--color-sage-300)' },
                iconTheme: { primary: 'var(--color-sage-300)', secondary: 'var(--color-ink-900)' },
              },
              error: {
                style: { borderLeftColor: 'var(--color-rust-300)' },
                iconTheme: { primary: 'var(--color-rust-300)', secondary: 'var(--color-ink-900)' },
              },
            }}
          />
          
          {/* Use the wrapper here instead of hardcoding Header/Footer */}
          <MainLayoutWrapper categories={navCategories} chatEnabled={chatEnabled}>
            {children}
          </MainLayoutWrapper>


          <AnalyticsRedaction />
          <TrackingScripts />
          {process.env.NEXT_PUBLIC_LOCAL_REVIEW_MODE === '1' && <LocalReviewGuard />}
          <AttributionBoot />
          <JourneyAnalytics />
          <Suspense fallback={null}>
            <OfferBoot />
            <VersionGuard />
          </Suspense>
          <OfferPrompt />

          <CookieConsent />
          
          </OfferEligibilityProvider>
          </OfferProvider>
        </CartProvider>
        </ShopSettingsProvider>
      </body>
    </html>
  );
}
