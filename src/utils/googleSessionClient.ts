'use client'
// src/utils/googleSessionClient.ts - the page's one instance of the capture.
import { GOOGLE_DATALAYER_ENABLED, GOOGLE_GTM_QA_ENABLED, googleConsent } from './googleMeasurement'
import { createSessionCapture } from './googleSessionCapture'

// Built on first use, never at import. This module sits inside an import cycle
// (googleMeasurement -> consent -> googleConsentEvidence -> here ->
// googleMeasurement); reading GOOGLE_DATALAYER_ENABLED while the bundle was
// still evaluating that cycle threw "Cannot access before initialization" on
// the home page. By the time anything calls a method, every module is ready.
let instance: ReturnType<typeof createSessionCapture> | null = null
const capture = () => (instance ??= createSessionCapture({
  enabled: typeof window !== 'undefined' && GOOGLE_DATALAYER_ENABLED && !GOOGLE_GTM_QA_ENABLED,
  consent: () => googleConsent().analytics_storage,
  send: async reason => {
    const res = await fetch('/api/google/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }), keepalive: true,
    })
    if (res.status !== 200) return false
    const body = await res.json().catch(() => null) as { captured?: boolean } | null
    return body?.captured === true
  },
  setTimer: (fn, ms) => window.setTimeout(fn, ms),
  clearTimer: h => window.clearTimeout(h as number),
}))

export const googleSessionCapture = {
  attempt: (reason: Parameters<ReturnType<typeof createSessionCapture>['attempt']>[0]) => capture().attempt(reason),
  schedule: () => capture().schedule(),
  cancel: () => { if (instance) instance.cancel() },
  isDone: () => capture().isDone(),
  pending: () => (instance ? instance.pending() : 0),
}
