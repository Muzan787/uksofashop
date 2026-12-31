'use client'
// What an admin page shows when it breaks: what happened in plain words, a way
// to try again, and the reference staff can pass on. The real error stays in the server log.
import Link from 'next/link'
import { useEffect } from 'react'

export function PageError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <div className="adm-empty" role="alert">
      <b>This page didn’t load</b>
      <p>Nothing was changed. It is usually a short connection problem, so try again first. If it keeps happening, check Status.</p>
      {error.digest && <p>Reference: <span className="font-mono">{error.digest}</span></p>}
      <div className="adm-actions mt-2">
        <button type="button" className="adm-btn" data-kind="primary" onClick={retry}>Try again</button>
        <Link href="/admin/status" className="adm-btn" style={{ marginTop: 0 }}>Open Status</Link>
      </div>
    </div>
  )
}
