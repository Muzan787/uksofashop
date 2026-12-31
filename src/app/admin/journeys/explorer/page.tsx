import type { Metadata } from 'next'
import Link from 'next/link'
import { EmptyState, Metric, Metrics, Note, PageHeader, Panel } from '@/components/Admin/kit/ui'
import { requireAdmin } from '@/utils/auth'
import { createClient } from '@/utils/supabase/server'
import { aggregateJourneys, loadJourneyReport, stageOf } from '@/utils/journeyReport'
import { HOME_SECTIONS, JOURNEY_KINDS, PAGE_TYPES } from '@/utils/journeyContract'
import { dualTimeText } from '@/utils/adminTime'
export const dynamic='force-dynamic'
export const metadata:Metadata={title:'Technical event explorer',robots:{index:false,follow:false}}
// Run 5: this is the raw explorer, moved from /admin/journeys. Its per-request order-association
// lookup (the old lifecycle view) took 9.3 s for a one-day selection and broke the
// page on the API's 8 s timeout, so it is gone; funnels and order links live on
// /admin/journeys (the 15-minute session rollup).
/** Rows shown in each table; the CSV carries every one. */
const TOP=10
const homeOrder=(s:string|null)=>String(HOME_SECTIONS.indexOf(s as typeof HOME_SECTIONS[number])+1).padStart(2,'0')
export default async function Journeys({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}) {
  await requireAdmin()
  const sp=await searchParams
  const report=await loadJourneyReport(sp)
  const rows=report.rows, sessions=new Set(rows.map(r=>r.session_key)).size
  const ids=[...new Set(rows.map(r=>r.product_id).filter((v):v is string=>!!v))].slice(0,200)
  const named=ids.length?await (await createClient()).from('products').select('id, title').in('id',ids):{data:[]}
  const names=new Map((named.data??[]).map(p=>[p.id,p.title]))
  const groups=[
    ['Source / campaign',aggregateJourneys(rows,r=>r.source+' / '+(r.campaign||'unattributed'))],
    ['Product engagement',aggregateJourneys(rows,r=>r.product_id?names.get(r.product_id)??r.product_id:'No product')],
    ['CTA position and outcome',aggregateJourneys(rows.filter(r=>r.cta_position),r=>r.cta_position+' / '+r.event)],
    ['Scroll depth',aggregateJourneys(rows.filter(r=>r.scroll_percent),r=>r.page_path+' / '+r.scroll_percent+'%')],
    // Run 11: how far down the home page shoppers get, and where they click from.
    ['Home sections reached',aggregateJourneys(rows.filter(r=>r.page_path==='/'&&r.event==='section_view'&&r.section),r=>homeOrder(r.section)+' '+r.section)],
    ['Home clicks by section',aggregateJourneys(rows.filter(r=>r.page_path==='/'&&r.section&&(r.event==='product_click'||r.event==='navigation'||r.event.endsWith('_outbound'))),r=>r.section+' → '+(r.destination||r.event))],
    ['Fabric / configuration',aggregateJourneys(rows.filter(r=>stageOf(r.event)==='configuration'),r=>r.event+' / '+(r.option_code||'no catalogue code'))],
    ['Cart progression',aggregateJourneys(rows.filter(r=>stageOf(r.event)==='cart'),r=>r.event+' / '+(r.cta_position||'other'))],
    ['Checkout progression',aggregateJourneys(rows.filter(r=>stageOf(r.event)==='checkout'),r=>r.event+' / '+(r.step||r.error_code||''))],
    ['Checkout exits: last observed field',aggregateJourneys(rows.filter(r=>r.event==='checkout_exit'),r=>(r.step||'unknown step')+' / '+(r.field_category||'no field observed')+' / '+(r.error_code||'no active validation error'))],
    ['WhatsApp / phone',aggregateJourneys(rows.filter(r=>stageOf(r.event)==='enquiry'),r=>r.event+' / '+(r.cta_position||'other'))],
    ['Device',aggregateJourneys(rows,r=>r.device)],
    ['Navigation',aggregateJourneys(rows.filter(r=>r.destination),r=>r.page_path+' → '+r.destination)],
  ] as const
  const words = (v: string) => v.replaceAll('_', ' ')
  const select = (name: string, label: string, values: readonly string[]) => (
    <label className="adm-field" key={name}>
      <span>{label}</span>
      <select name={name} defaultValue={sp[name] || ''} className="adm-input">
        <option value="">All</option>{values.map(v => <option key={v} value={v}>{words(v)}</option>)}
      </select>
    </label>)
  const text = (name: string, label: string) => (
    <label className="adm-field" key={name}><span>{label}</span><input name={name} defaultValue={sp[name] || ''} className="adm-input" /></label>)
  const query = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => !!e[1]))
  return (
    <div className="adm-stack">
      <PageHeader
        title="Event explorer"
        crumbs={[{ href: '/admin/journeys', label: 'Journeys' }]}
        intro="Every step recorded for visitors who allowed statistics, kept for 90 days. Dates are Pakistan days. Codes only: never a name, a phone number or anything typed."
        actions={<a href={'/admin/journeys/export?' + query} className="adm-btn" download>Download CSV</a>}
      />
      <form method="get" className="adm-panel grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4 lg:p-5">
        <label className="adm-field"><span>From</span><input className="adm-input" type="date" name="from" defaultValue={report.from} /></label>
        <label className="adm-field"><span>To</span><input className="adm-input" type="date" name="to" defaultValue={report.to} /></label>
        {select('stage', 'Stage', ['engagement', 'configuration', 'cart', 'checkout', 'enquiry', 'order'])}
        {select('event', 'Event', JOURNEY_KINDS)}
        {select('page_type', 'Kind of page', PAGE_TYPES)}
        {select('device', 'Device', ['mobile', 'tablet', 'desktop'])}
        {select('source', 'Source', ['google', 'meta', 'direct_or_unattributed', 'other'])}
        {text('campaign', 'Campaign')}{text('product', 'Product ID')}{text('session', 'Visit key')}
        <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-4">
          <button type="submit" className="adm-btn" data-kind="primary">Show events</button>
          <Link href="/admin/journeys/explorer" className="adm-btn">Clear</Link>
        </div>
      </form>
      {report.error && <Note tone="bad" role="alert">{report.error}</Note>}
      {report.truncated && <Note tone="warn" role="status">Only the first 5,000 events of this period were read. Choose a shorter period before trusting the totals.</Note>}
      <Metrics label="This selection" cols={3}>
        <Metric label="Events" value={rows.length.toLocaleString('en-GB')} note="Recorded interactions" />
        <Metric label="Visits" value={sessions.toLocaleString('en-GB')} note="Visits that allowed statistics, not every visitor" />
        <Metric label="Page views" value={new Set(rows.map(r => r.page_view_key)).size.toLocaleString('en-GB')} note="In this selection" />
      </Metrics>
      {rows.length === 0 && !report.error && <EmptyState title="No events here" body="Nothing was recorded for these days and filters. Try more days or clear the filters." />}
      {rows.length > 0 && <>
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
          {groups.filter(([, buckets]) => buckets.length > 0).map(([title, buckets]) => (
            <Panel key={title} title={title} flush>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead><tr><th scope="col">What</th><th scope="col" className="num">Events</th><th scope="col" className="num">Visits</th><th scope="col" className="num">Of visits</th></tr></thead>
                  <tbody>{buckets.slice(0, TOP).map(b => <tr key={b.label}><td className="break-words">{words(b.label)}</td><td className="num">{b.events}</td><td className="num">{b.sessions}</td><td className="num">{sessions ? (100 * b.sessions / sessions).toFixed(1) : '0'}%</td></tr>)}</tbody>
                </table>
              </div>
              {buckets.length > TOP && <p className="m-0 px-5 pb-4 text-sm text-ink-500">The top {TOP} of {buckets.length}. The CSV has them all.</p>}
            </Panel>
          ))}
        </div>
        <Panel title={rows.length > 200 ? 'The first 200 events' : 'Events in order'} flush>
          <div className="adm-table-wrap">
            <table className="adm-table" data-cards="">
              <thead><tr><th scope="col">When</th><th scope="col">Visit</th><th scope="col">Event</th><th scope="col">Page</th><th scope="col">Detail</th></tr></thead>
              <tbody>{rows.slice(0, 200).map((r, i) => (
                <tr key={i}>
                  <td data-label="When" className="whitespace-nowrap">{dualTimeText(r.created_at)}</td>
                  <td data-label="Visit"><Link className="font-mono underline" href={'?' + new URLSearchParams({ ...Object.fromEntries(query), session: r.session_key })}>{r.session_key}</Link></td>
                  <td data-label="Event">{words(r.event)}</td>
                  <td data-label="Page" className="break-all">{r.page_path}</td>
                  <td data-label="Detail">{r.option_code || r.step || r.cta_position || r.section || r.outcome || '–'}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </Panel>
        <p className="m-0 text-sm text-zinc-600">A visit is one browser session; the same person on another device counts again. An exit shows the last field touched and any check that was failing, not proof of why someone left.</p>
      </>}
    </div>
  )
}
