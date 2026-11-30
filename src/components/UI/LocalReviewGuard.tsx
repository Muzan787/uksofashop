'use client'

// Run 11 LOCAL REVIEW build only (rendered by the root layout when
// NEXT_PUBLIC_LOCAL_REVIEW_MODE=1). Wraps the browser's fetch before any
// effect runs, so nothing in the page can write to production Supabase or
// reach an analytics / conversion endpoint. Renders nothing.

import { installLocalReviewGuard } from '@/utils/localReview'

if (typeof window !== 'undefined') installLocalReviewGuard()

export default function LocalReviewGuard() {
  return null
}
