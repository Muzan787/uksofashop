'use client'
// src/components/UI/CookieConsent.tsx

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  getConsent, grantConsent, revokeConsent,
  CONSENT_CHANGED_EVENT, CONSENT_GRANTED_EVENT, CONSENT_REOPEN_EVENT,
} from '@/utils/consent'
import { useDialog } from './useDialog'

/**
 * The stored answer, as an external store. consent.ts already fires
 * CONSENT_CHANGED_EVENT whenever the value moves, so it subscribes cleanly
 * and the first client render knows the answer rather than discovering it one
 * render later.
 */
function subscribeConsent(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange)
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onChange)
}

/**
 * The server, and the hydrating client, cannot read localStorage - and
 * "cannot tell yet" is not the same answer as "never asked". Returning null
 * here would make the banner render during hydration for every visitor who
 * has already answered, and then vanish: a flash of a modal on every page
 * load. UNKNOWN keeps it closed until the real value is readable.
 */
const UNKNOWN = 'unknown'
const unknownConsent = () => UNKNOWN

/**
 * The cookie question, asked as a modal.
 *
 * It was a non-modal sheet that could be scrolled past, and most people did:
 * of the visitors arriving from Meta ads, 55% never answered it at all - not
 * refused, just never touched - and the Pixel can only see the ones who say
 * yes. A modal asks the question once and gets an answer either way.
 *
 * What keeps it on the right side of PECR and the ICO's guidance is that
 * refusing is exactly as easy as accepting: two buttons of the same size and
 * weight, side by side, one tap each, and Escape counts as "Essential only".
 * There is no cookie wall - the site is fully usable after either answer -
 * and no pre-ticked anything. The backdrop does not dismiss it, because a tap
 * outside is not an answer.
 */
export default function CookieConsent() {
  // The stored answer: 'granted', 'denied', null for never asked, or UNKNOWN
  // while the value is not yet readable. Read from the store rather than
  // assigned inside an effect, which is what made the first-time render
  // cascade.
  const stored = useSyncExternalStore(subscribeConsent, getConsent, unknownConsent)
  const pathname = usePathname()

  const [reopened, setReopened] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [entered, setEntered] = useState(false)

  // Asked only when we know nobody has answered, or when the footer link
  // asks for it back. UNKNOWN deliberately does not open it.
  const open = (reopened || stored === null) && !dismissed

  // Already granted when the page loaded: tell TrackingScripts and
  // AttributionBoot they may run. On arrival only - grantConsent() dispatches
  // this itself when the answer is given here, and keying the effect to the
  // stored value instead would fire it a second time and re-run the
  // attribution capture behind it.
  useEffect(() => {
    if (getConsent() === 'granted') window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT))
  }, [])

  // The footer link and the /cookies page ask for it back.
  useEffect(() => {
    const onReopen = () => { setDismissed(false); setReopened(true) }
    window.addEventListener(CONSENT_REOPEN_EVENT, onReopen)
    return () => window.removeEventListener(CONSENT_REOPEN_EVENT, onReopen)
  }, [])

  // The entrance transition, one frame after the dialog is in the DOM.
  useEffect(() => {
    if (!open) return
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [open])

  function answer(status: 'granted' | 'denied') {
    setEntered(false)
    setTimeout(() => {
      setDismissed(true)
      setReopened(false)
      if (status === 'granted') grantConsent()
      else revokeConsent({ reload: getConsent() === 'granted' })
    }, 260)
  }

  // Never over the staff admin: nobody there is a shopper, nothing is tracked,
  // and an unanswered box covered the orders list on every new device.
  if (!open || pathname?.startsWith('/admin')) return null

  // Run 11 put product pages on the non-blocking sheet too. Run 13 measured
  // the cost: on product-page landings (where both winning Meta ads land) the
  // share of sessions answering fell from 74.2% (15-29 Nov) to 63.2% (1-7 Dec)
  // (other landings, unchanged, held at ~52%) and refusals did not rise - people
  // scrolled past it, as the October sheet
  // had shown. Product pages are back on the modal: it clears the moment either
  // button is tapped, so the buy bar is covered only until the visitor answers.
  // Checkout keeps the sheet, so Place order is never locked behind it.
  return isCheckoutPage(pathname)
    ? <ConsentSheet entered={entered} onAnswer={answer} />
    : <ConsentDialog entered={entered} onAnswer={answer} />
}

/** Basket/checkout only: the one place the question must not lock the page. */
export function isCheckoutPage(pathname: string | null): boolean {
  if (!pathname) return false
  return pathname === '/checkout' || pathname.startsWith('/checkout/')
}

/**
 * Publishes how much of the viewport bottom the open panel occupies on <html>
 * as --consent-h. Run 14: measured from the panel's top edge to the bottom of
 * the viewport, not its box height. From sm up the sheet floats 20px above the
 * bottom (sm:bottom-5), and publishing only its height left the pinned
 * checkout bar's last 20px under the sheet at 768px wide.
 */
function usePublishHeight(panel: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = panel.current
    if (!el) return
    const root = document.documentElement
    const set = () => {
      const r = el.getBoundingClientRect()
      const occupied = Math.max(r.height, window.innerHeight - r.top)
      root.style.setProperty('--consent-h', `${Math.ceil(occupied)}px`)
    }
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    window.addEventListener('resize', set)
    // The sheet slides up 16px as it enters; re-measure once it has settled.
    el.addEventListener('transitionend', set)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', set)
      el.removeEventListener('transitionend', set)
      root.style.removeProperty('--consent-h')
    }
  }, [panel])
}

/**
 * The same question as a sheet: no dim, no focus trap, the page stays usable,
 * and Escape still counts as "Essential only". Nothing non-essential runs
 * until a choice is made, so ignoring it is a refusal (PECR).
 */
function ConsentSheet({
  entered, onAnswer,
}: {
  entered: boolean
  onAnswer: (status: 'granted' | 'denied') => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  usePublishHeight(panel)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onAnswer('denied') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onAnswer])
  return (
    <div
      ref={panel}
      role="region"
      aria-labelledby="consent-heading"
      data-consent-sheet=""
      className={`fixed inset-x-0 bottom-0 z-consent mx-auto max-w-[760px] rounded-t-lg border border-ink-700 bg-ink-900 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-e3 transition-[transform,opacity] duration-base ease-out-expo sm:bottom-5 sm:rounded-md sm:px-5 sm:py-4 ${
        entered ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
      }`}
    >
      <ConsentBody onAnswer={onAnswer} />
    </div>
  )
}

/**
 * Rendered only while the question is open, because useDialog locks the page
 * and traps focus for as long as it is mounted.
 */
function ConsentDialog({
  entered, onAnswer,
}: {
  entered: boolean
  onAnswer: (status: 'granted' | 'denied') => void
}) {
  // Escape is a refusal, not a dismissal: leaving the question unanswered
  // would just ask it again on the next page, and a keyboard user must be
  // able to get out with one key the way a thumb gets out with one tap.
  // Centred (Run 13, owner's request). It does not publish --consent-h: the
  // buy bars stay where they are underneath, and the dialog clears the moment
  // either button is tapped.
  const panel = useDialog<HTMLDivElement>(() => onAnswer('denied'))

  return (
    <div className="fixed inset-0 z-consent flex items-center justify-center p-4">
      {/* The dim. Not a button: tapping it answers nothing, so it does nothing. */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-ink-900/55 transition-opacity duration-base ease-out-expo motion-reduce:transition-none ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-heading"
        data-consent-dialog=""
        className={`relative max-h-[calc(100dvh-32px)] w-full max-w-[480px] overflow-y-auto rounded-lg border border-ink-700 bg-ink-900 px-5 py-5 shadow-e3 outline-none transition-[transform,opacity] duration-base ease-out-expo motion-reduce:transition-none sm:px-6 sm:py-6 ${
          entered ? 'scale-100 opacity-100' : 'scale-[0.97] opacity-0'
        }`}
      >
        <ConsentBody onAnswer={onAnswer} stacked />
      </div>
    </div>
  )
}

const CONSENT_BUTTON =
  'hover-btn flex min-h-12 flex-1 items-center justify-center rounded-sm border px-4 ' +
  'text-caption font-bold transition-colors duration-swift ease-out-expo sm:flex-none sm:min-w-[150px]'

/** The words and the two equal buttons, shared by the modal and the sheet. */
function ConsentBody({
  onAnswer, stacked = false,
}: {
  onAnswer: (status: 'granted' | 'denied') => void
  /** Centred dialog: words above, the two equal buttons side by side below. */
  stacked?: boolean
}) {
  const button = stacked
    ? CONSENT_BUTTON.replace(' sm:flex-none sm:min-w-[150px]', '')
    : CONSENT_BUTTON
  return (
    <div className={stacked ? 'flex flex-col gap-4' : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5'}>
      <div className="min-w-0 flex-1">
        <h2 id="consent-heading" className="m-0 text-body-sm font-semibold text-calico-50">
          Cookies on UK Sofa Shop
        </h2>
        <p className="m-0 mt-1 text-caption leading-relaxed text-calico-300">
          Essential cookies keep your basket and checkout working. With your permission,
          analytics and advertising help us improve the shop and measure our ads.{' '}
          <Link href="/cookies" className="hover-link font-semibold text-ember-300">
            Learn more
          </Link>
        </p>
      </div>

      <div className={stacked ? 'flex gap-2' : 'flex shrink-0 gap-2 sm:w-auto'}>
        <button
          type="button"
          onClick={() => onAnswer('denied')}
          className={`${button} border-calico-50/30 text-calico-50`}
        >
          Essential only
        </button>
        <button
          type="button"
          onClick={() => onAnswer('granted')}
          className={`${button} border-ember-500 bg-ember-500 text-ink-900`}
        >
          Accept all
        </button>
      </div>
    </div>
  )
}
