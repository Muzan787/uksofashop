// src/utils/geo/ukIe.ts
//
// Is a visitor in the UK or Ireland? Answered here, on our own server, from
// the address ranges in ukIeRanges.ts. No visitor's address is sent anywhere.
//
// The answer is deliberately generous. Turning away a real customer costs a
// sale, letting in somebody abroad costs nothing, so 'unknown' (no usable
// address) is treated as welcome by everything that asks.
//
// This is a shop door, not a lock: somebody determined can get past any check
// by address with a VPN. Nothing private may rely on it.

import { IPV4_RANGES, IPV6_RANGES } from '@/utils/geo/ukIeRanges'

export type Whereabouts = 'inside' | 'outside' | 'unknown'

let four: Buffer | undefined
let six: Buffer | undefined

/** '81.2.3.4' as a number, or null. */
function parseV4(text: string): number | null {
  const parts = text.split('.')
  if (parts.length !== 4) return null
  let n = 0
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null
    n = n * 256 + Number(part)
  }
  return n
}

/** The first 64 bits of an IPv6 address as two 32-bit numbers, or null. */
function parseV6(text: string): [number, number] | null {
  const halves = text.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves[1] ? halves[1].split(':') : []
  if (halves.length === 1 ? head.length !== 8 : head.length + tail.length > 7) return null
  const groups = halves.length === 1 ? head : [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail]
  if (!groups.every(g => /^[0-9a-f]{1,4}$/i.test(g))) return null
  const [a, b, c, d] = groups.map(g => parseInt(g, 16))
  return [a * 65536 + b, c * 65536 + d]
}

/** Addresses that only mean something inside a network: never a visitor's. */
function isPrivateV4(n: number): boolean {
  const a = Math.floor(n / 2 ** 24)
  const b = Math.floor(n / 2 ** 16) % 256
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168)
}

function inV4(n: number): boolean {
  four ??= Buffer.from(IPV4_RANGES, 'base64')
  let lo = 0
  let hi = four.length / 8 - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (n < four.readUInt32BE(mid * 8)) hi = mid - 1
    else if (n > four.readUInt32BE(mid * 8 + 4)) lo = mid + 1
    else return true
  }
  return false
}

function inV6([high, low]: [number, number]): boolean {
  six ??= Buffer.from(IPV6_RANGES, 'base64')
  const compare = (at: number) => {
    const h = six!.readUInt32BE(at)
    return high !== h ? high - h : low - six!.readUInt32BE(at + 4)
  }
  let lo = 0
  let hi = six.length / 16 - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (compare(mid * 16) < 0) hi = mid - 1
    else if (compare(mid * 16 + 8) > 0) lo = mid + 1
    else return true
  }
  return false
}

/** Where one address is. Tolerates a port, brackets and IPv4-in-IPv6. */
export function whereIs(address: string | null | undefined): Whereabouts {
  let text = (address ?? '').trim().toLowerCase()
  const bracketed = text.match(/^\[([^\]]+)\](?::\d+)?$/)
  if (bracketed) text = bracketed[1]
  text = text.replace(/%.*$/, '').replace(/^::ffff:(?=\d+\.)/, '')
  if (/^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(text)) {
    const n = parseV4(text.split(':')[0])
    return n === null || isPrivateV4(n) ? 'unknown' : inV4(n) ? 'inside' : 'outside'
  }
  const n = text.includes(':') ? parseV6(text) : null
  if (!n) return 'unknown'
  // Everyday IPv6 addresses all start with 2 or 3; the rest are loopback,
  // link-local and private.
  if (Math.floor(n[0] / 2 ** 29) !== 1) return 'unknown'
  return inV6(n) ? 'inside' : 'outside'
}

/**
 * Where the visitor behind a request is.
 *
 * Hostinger's CDN puts the visitor's address in X-Real-IP and in
 * X-Forwarded-For. Both are looked at and either one saying "inside" is
 * enough, so a change at Hostinger cannot shut out every customer.
 */
export function visitorWhereabouts(headers: Headers): Whereabouts {
  const found = [
    headers.get('x-forwarded-for')?.split(',')[0],
    headers.get('x-real-ip'),
  ].map(whereIs)
  if (found.includes('inside')) return 'inside'
  return found.includes('outside') ? 'outside' : 'unknown'
}
