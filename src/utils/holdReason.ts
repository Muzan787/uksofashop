// src/utils/holdReason.ts
//
// Why an order is on hold (Run 28): a listed reason, a note, or both, as one
// line in the order's history. Pure, so it is tested.

export const HOLD_REASONS = ['Can’t reach the customer', 'Customer asked to wait until they’re sure'] as const

export function holdReason(choice: unknown, note: string | undefined): string {
  const picked = (HOLD_REASONS as readonly unknown[]).includes(choice) ? String(choice) : ''
  const extra = (note ?? '').trim()
  return picked && extra ? `${picked}: ${extra}` : picked || extra
}
