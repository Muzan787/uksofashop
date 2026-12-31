// src/app/admin/layout.tsx
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { AdminShell } from '@/components/Admin/kit/AdminShell'
import { logout } from '@/app/actions/auth'
import { currentAdminEmail } from '@/utils/auth'
import '@/components/Admin/kit/admin-kit.css'
import '@/components/Admin/kit/admin-brand.css'

// Applies to every page under /admin. robots.txt already disallows the path,
// but that only asks crawlers not to fetch it - noindex is what keeps it out
// of the index if a URL is ever discovered another way.
export const metadata: Metadata = {
  title: {
    template: '%s | Admin',
    default: 'Admin',
  },
  robots: { index: false, follow: false },
  // The owner's installable app, scoped to /admin. Overrides the customer
  // manifest inherited from the root layout, so installing from inside the
  // admin panel gives an app that opens the dashboard rather than the shop.
  manifest: '/admin/manifest.webmanifest',
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The second of four checks (proxy, this layout, each server action, the
  // database). proxy.ts already turns non-admins away; this one means a gap
  // in the proxy's matcher can never render the panel on its own.
  const adminEmail = await currentAdminEmail()
  if (adminEmail === null) notFound()

  // The frame, menus, search and dialogs are the shared admin design
  // (components/Admin/kit). It is hidden when a page is printed.
  return <AdminShell email={adminEmail} signOut={logout}>{children}</AdminShell>
}
