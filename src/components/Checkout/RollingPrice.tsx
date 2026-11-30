'use client'
// src/components/Checkout/RollingPrice.tsx
//
// Run 12 (owner's inspiration: a checkout where the offer visibly "rolls the
// price down"). When the offer comes off, the total counts down from the list
// price to the price paid once, so the saving is something the shopper sees
// happen rather than a second number to compare. Ours, CSS-free and tiny; no
// third-party component. Instant for reduced motion; screen readers get the
// final figure only.

import { useEffect, useRef, useState } from 'react'

export default function RollingPrice({ value, from, format, className = '' }: {
  value: number
  /** Where the first roll starts (the list total). Ignored when not higher. */
  from?: number
  format: (n: number) => string
  className?: string
}) {
  const [shown, setShown] = useState(value)
  const last = useRef<number | null>(null)
  useEffect(() => {
    const start = last.current ?? (from !== undefined && from > value ? from : value)
    last.current = value
    let raf = 0
    if (start === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      raf = requestAnimationFrame(() => setShown(value))
      return () => cancelAnimationFrame(raf)
    }
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 900)
      const e = 1 - Math.pow(1 - k, 3)
      setShown(k < 1 ? start + (value - start) * e : value)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, from])
  const rounded = Number.isInteger(value) ? Math.round(shown) : Math.round(shown * 100) / 100
  return (
    <span className={className}>
      <span aria-hidden="true">{format(rounded)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}
