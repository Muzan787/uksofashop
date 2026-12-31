// The delivery-areas editor in Settings, checked the same way before it is
// sent as private.save_delivery_fees() checks it again.

// A type, not an interface, so it can be sent to the database as JSON.
export type FeeArea = { region: string; fee: number }
export interface FeeAreaInput { from: FeeArea | null; region: string; fee: string; outcodes: string }

const OUTCODE = /^[A-Z]{1,2}[0-9][A-Z0-9]?$/

/** "ex1, EX2 ex2" → ["EX1", "EX2"]. */
export function splitOutcodes(text: string): string[] {
  return [...new Set(text.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean))]
}

export const FEE_REFUSALS: Record<string, string> = {
  BAD_CODES: 'List the postcode districts, like EX1 EX2.',
  BAD_CODE: 'Use the first half of each postcode only, like EX1. Check: ',
  NO_CODES: 'Add at least one postcode district.',
  BAD_REGION: 'Give the area a name of 2 to 60 letters.',
  BAD_FEE: 'The charge must be more than £0 and no more than £100.',
  AREA_EXISTS: 'There’s already an area with this name and charge. Add the districts to that one.',
  AREA_CHANGED: 'Someone changed this area just now. Reload the page and try again.',
  CODE_ELSEWHERE: 'These are already in another area. Take them out of it first: ',
  NOT_AUTHORISED: 'Please sign in again.',
}

/** The database's refusal as a sentence, with the districts it named. */
export function feeRefusal(message: string, details?: string | null): string {
  const code = message.match(/[A-Z]+(?:_[A-Z]+)+/)?.[0] ?? ''
  const text = FEE_REFUSALS[code]
  if (!text) return 'That didn’t save. Try again.'
  return text.endsWith(': ') ? `${text}${details ?? 'one of the districts'}.` : text
}

export type CheckedArea = { ok: true; p: { from: FeeArea | null; region: string; fee: number; outcodes: string[] } } | { ok: false; text: string }

export function checkFeeArea(input: FeeAreaInput): CheckedArea {
  const region = input.region.trim()
  const outcodes = splitOutcodes(input.outcodes)
  const bad = outcodes.filter(c => !OUTCODE.test(c))
  if (region.length < 2 || region.length > 60) return { ok: false, text: FEE_REFUSALS.BAD_REGION }
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(input.fee.trim())) return { ok: false, text: FEE_REFUSALS.BAD_FEE }
  const fee = Number(input.fee)
  if (!(fee > 0 && fee <= 100)) return { ok: false, text: FEE_REFUSALS.BAD_FEE }
  if (outcodes.length === 0) return { ok: false, text: FEE_REFUSALS.NO_CODES }
  if (bad.length > 0) return { ok: false, text: `${FEE_REFUSALS.BAD_CODE}${bad.join(' ')}.` }
  return { ok: true, p: { from: input.from, region, fee, outcodes } }
}
