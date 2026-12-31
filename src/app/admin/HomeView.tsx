// src/app/admin/HomeView.tsx
//
// Home (admin upgrade C1-C5; Run 28 design), given what page.tsx loaded: the
// figures, what needs doing in order, who is waiting, whether everything is
// working, and the latest five orders. The pieces are shared (components/Admin/kit).
import Link from 'next/link'
import { HealthPanel, LatestOrders, TaskList, WaitingList } from '@/components/Admin/kit/HomePieces'
import { Icon } from '@/components/Admin/kit/icons'
import { Metric, Metrics, PageHeader } from '@/components/Admin/kit/ui'
import type { HealthReport } from '@/utils/health/checks'
import { money, shortCode } from '@/app/admin/orders/OrderBits'
import { adminStatusLabel } from '@/utils/adminStatus'
import { dualTimeText } from '@/utils/adminTime'
import type { WaitingChip } from '@/utils/adminWaiting'
import type { AdminTask } from '@/utils/adminTasks'

export interface HomeViewProps {
  needsAttention: number
  waitingToConfirm: number
  toCollect: number
  productsOnSale: number
  confirmedRevenue: number
  chips: WaitingChip[]
  tasks: AdminTask[]
  latest: { id: string; status: string | null; is_test: boolean; customer_name: string; total_amount: number; created_at: string | null }[]
  health: HealthReport
}

export default function HomeView({ needsAttention, waitingToConfirm, toCollect, productsOnSale, confirmedRevenue, chips, tasks, latest, health }: HomeViewProps) {
  // Only what isn't green, problems first, in the Status page's own words.
  const checks = health.checks.filter(c => c.state !== 'ok').sort((a, b) => (a.state === b.state ? 0 : a.state === 'red' ? -1 : 1))
  return (
    <div className="adm-stack">
      <PageHeader
        title="Home"
        intro="What needs doing, in order, and where to do it. Figures count real orders only."
        actions={<>
          <Link href="/admin/inventory/new" className="adm-btn">Add a product</Link>
          <Link href="/admin/orders/new" className="adm-btn adm-only-phone" data-kind="primary"><Icon name="plus" size={17} /> WhatsApp or phone order</Link>
        </>}
      />
      <Metrics label="The shop at a glance">
        <Metric label="Needs attention" value={needsAttention} note="Waiting, confirmed or on hold" href="/admin/orders?status=attention" tone={needsAttention > 0 ? 'action' : 'plain'} />
        <Metric label="Waiting to confirm" value={waitingToConfirm} note="Not yet confirmed by the customer" href="/admin/orders?status=pending_cod" tone={waitingToConfirm > 0 ? 'action' : 'plain'} />
        <Metric label="To collect" value={money(toCollect)} note="On orders not yet delivered" href="/admin/orders?status=attention" />
        <Metric label="Confirmed to date" value={money(confirmedRevenue)} note={`${productsOnSale} products on sale`} href="/admin/business" tone="good" />
      </Metrics>
      <div className="adm-split">
        <div className="adm-stack">
          <TaskList tasks={tasks} />
          <LatestOrders allHref="/admin/orders?status=all" orders={latest.map(o => ({ id: o.id, code: `#${shortCode(o.id)}`, status: o.status, statusLabel: adminStatusLabel(o.status), test: o.is_test, customer: o.customer_name, total: money(o.total_amount), placed: dualTimeText(o.created_at) }))} />
        </div>
        <div className="adm-stack">
          <WaitingList items={chips.map(c => ({ key: c.key, label: c.label, href: c.href }))} />
          <HealthPanel headline={health.headline} state={health.state === 'ok' ? 'good' : health.state === 'red' ? 'bad' : 'action'} items={checks.map(c => ({ key: c.key, title: c.title, summary: c.summary, tone: c.state === 'red' ? 'bad' : 'action' }))} />
        </div>
      </div>
    </div>
  )
}
