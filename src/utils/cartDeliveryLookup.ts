// src/utils/cartDeliveryLookup.ts
//
// Run 23.1: the one place the basket asks "do you deliver here?". Both the
// background check (as the postcode is typed) and the "Check delivery &
// continue" press go through it, so they cannot race:
//
// - every change of postcode starts a new generation; an answer that comes
//   back for an older generation is ignored, and so can never show a fee or
//   dates for a postcode that is no longer typed, or clear a newer "checking";
// - a press while the same postcode is already being checked waits for that
//   same request instead of sending a second one;
// - a blank or half postcode is simply "idle" (nothing to check), never stuck
//   on "checking";
// - a failed request is "failed", never "checked".
//
// No React in here, so the rules are tested on their own
// (scripts/cart-delivery-lookup.test.cjs). The server check itself is the
// existing checkDeliveryPostcode; nothing new is asked of the server.

export type CartLookupState<R> =
  | { kind: 'idle' }
  | { kind: 'checking'; postcode: string }
  | { kind: 'done'; postcode: string; result: R }
  | { kind: 'failed'; postcode: string }

export function createCartDeliveryLookup<R>(options: {
  check: (postcode: string) => Promise<R>
  normalise: (raw: string) => string
  isValid: (raw: string) => boolean
  onState: (state: CartLookupState<R>) => void
}) {
  let generation = 0
  let postcode = ''
  let state: CartLookupState<R> = { kind: 'idle' }
  let inflight: { generation: number; promise: Promise<CartLookupState<R> | null> } | null = null
  let disposed = false

  const emit = (next: CartLookupState<R>) => {
    state = next
    if (!disposed) options.onState(next)
  }

  return {
    /** The postcode as typed. Anything older is forgotten at once. */
    setPostcode(raw: string) {
      const next = options.isValid(raw) ? options.normalise(raw) : ''
      if (next && next === postcode && state.kind !== 'idle') return
      generation += 1
      inflight = null
      postcode = next
      emit({ kind: 'idle' })
    },
    /**
     * Checks the current postcode, or joins the check already running for it.
     * Resolves with the answer for this postcode, or null when the postcode
     * changed (or the basket closed) before the answer came back.
     */
    check(): Promise<CartLookupState<R> | null> {
      if (!postcode) return Promise.resolve(state)
      if (state.kind === 'done' && state.postcode === postcode) return Promise.resolve(state)
      if (inflight && inflight.generation === generation) return inflight.promise
      generation += 1
      const mine = generation
      const asked = postcode
      emit({ kind: 'checking', postcode: asked })
      const promise = options.check(asked).then(
        result => {
          if (disposed || mine !== generation) return null
          inflight = null
          const done: CartLookupState<R> = { kind: 'done', postcode: asked, result }
          emit(done)
          return done
        },
        () => {
          if (disposed || mine !== generation) return null
          inflight = null
          const failed: CartLookupState<R> = { kind: 'failed', postcode: asked }
          emit(failed)
          return failed
        },
      )
      inflight = { generation: mine, promise }
      return promise
    },
    /** Forget the last failure so "Try again" sends a fresh request. */
    retry(): Promise<CartLookupState<R> | null> {
      if (state.kind === 'failed') state = { kind: 'idle' }
      return this.check()
    },
    current: () => state,
    /** The basket closed: nothing more is shown, whatever comes back. */
    dispose() {
      disposed = true
      generation += 1
      inflight = null
    },
  }
}
