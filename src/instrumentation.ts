// src/instrumentation.ts
//
// Runs once when the Next.js server starts. In production it does nothing.
// In the Run 11 local review build (LOCAL_REVIEW_MODE=1) it wraps the server's
// global fetch so no request can write to production Supabase or reach an
// analytics / conversion endpoint, whichever module makes it.

export async function register() {
  if (process.env.LOCAL_REVIEW_MODE !== '1') return
  const { installLocalReviewGuard } = await import('@/utils/localReview')
  installLocalReviewGuard()
}
