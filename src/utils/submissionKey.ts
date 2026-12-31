// src/utils/submissionKey.ts
//
// Run 28 (31 Dec 2026): the key one order is sent with.
//
// Pressing "Place order" again after the connection dropped used to be able to
// make a second order: the first may have been saved with only its reply lost.
// The same basket and details now carry the same key, and the database returns
// the order it already made (place_order_once). Change anything and it is a
// new order with a new key.
//
// Kept for this tab only, with a fingerprint of the order rather than its
// details: nothing personal is stored.

const STORE = 'uksofashop_order_submission'
let memory: { print: string; key: string } | null = null

/** cyrb53: short, stable, and not reversible to the details it was made from. */
export function fingerprint(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

export function submissionKey(order: unknown): string | null {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID !== 'function') return null
  const print = fingerprint(JSON.stringify(order))
  if (memory?.print !== print) {
    memory = null
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(STORE) ?? 'null') as { print?: string; key?: string } | null
      if (saved?.print === print && typeof saved.key === 'string') memory = { print, key: saved.key }
    } catch { /* unreadable: a new key below */ }
  }
  if (!memory) {
    memory = { print, key: crypto.randomUUID() }
    try { window.sessionStorage.setItem(STORE, JSON.stringify(memory)) } catch { /* kept in memory instead */ }
  }
  return memory.key
}

/** The order is confirmed on screen: the next one starts afresh. */
export function clearSubmissionKey(): void {
  memory = null
  try { window.sessionStorage.removeItem(STORE) } catch { /* nothing stored */ }
}
