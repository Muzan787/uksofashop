'use client'
// src/components/UI/useSmartSticky.ts
//
// Run 12 (owner: "the left side scrolls first and the right stays; when they
// match, both scroll together"). A plain `top: 76px` pin only works for a
// column shorter than the window: the product buy box is taller than a laptop
// screen, so its foot (delivery date, guarantees, "How ordering works") could
// never be seen while it was pinned.
//
// This sets the sticky `top` from the element's own height: a short column
// pins under the header; a tall one scrolls with the page until its bottom
// edge is in view and then holds there while the other column carries on.

import { useEffect, type RefObject } from 'react'

export function useSmartSticky(ref: RefObject<HTMLElement | null>, minWidth = 768, gap = 16) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const mq = window.matchMedia(`(min-width: ${minWidth}px)`)
    let raf = 0
    let settle: ReturnType<typeof setTimeout> | undefined
    const place = () => {
      raf = 0
      if (!mq.matches) { el.style.top = ''; return }
      // Whatever is pinned at the top right now (announcement, header if shown).
      const header = document.querySelector('header')
      const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0
      const topGap = Math.max(headerBottom, 36) + gap
      const fits = window.innerHeight - el.offsetHeight - gap
      el.style.top = `${Math.round(Math.min(topGap, fits))}px`
    }
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(place)
      // The header slides in and out; measure again once it has settled.
      clearTimeout(settle)
      settle = setTimeout(place, 360)
    }
    const ro = new ResizeObserver(queue)
    ro.observe(el)
    window.addEventListener('resize', queue)
    window.addEventListener('scroll', queue, { passive: true })
    mq.addEventListener('change', queue)
    place()
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', queue)
      window.removeEventListener('scroll', queue)
      mq.removeEventListener('change', queue)
      cancelAnimationFrame(raf)
      clearTimeout(settle)
    }
  }, [ref, minWidth, gap])
}
