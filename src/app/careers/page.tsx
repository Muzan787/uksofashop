// src/app/careers/page.tsx
//
// One open role, advertised and applied for on the page. The job copy is in
// src/constants/careers.ts; the form and its rules are in
// src/components/Careers/ApplicationForm.tsx and src/utils/careers.ts.

import type { Metadata } from 'next'
import { ArrowDown, Check, MessageCircle } from 'lucide-react'
import EditorialHero from '@/components/Editorial/EditorialHero'
import SectionHeading from '@/components/UI/SectionHeading'
import ApplicationForm from '@/components/Careers/ApplicationForm'
import { DUTIES, JOB, REQUIREMENTS } from '@/constants/careers'
import { SITE_URL } from '@/constants/site'
import { pageMetadata } from '@/utils/pageMetadata'
import { ORGANISATION_NAME, breadcrumbSchema, jsonLd } from '@/utils/schema'

const DESCRIPTION =
  'UK Sofa Shop is hiring a remote WhatsApp Customer Support Agent for UK-hours shifts: reply to customers, answer product and delivery questions, and take orders.'

export const metadata: Metadata = pageMetadata({
  title: `Careers: ${JOB.title}`,
  description: DESCRIPTION,
  path: '/careers',
})

/**
 * Google for Jobs reads this. A remote-only role must name where applicants
 * may live; the salary is asked in PKR, so that is Pakistan.
 */
function jobPostingSchema() {
  const list = (items: string[]) => `<ul>${items.map(i => `<li>${i}</li>`).join('')}</ul>`
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: JOB.title,
    description:
      `<p>${DESCRIPTION}</p><p><strong>What you will do</strong></p>${list(DUTIES)}` +
      `<p><strong>What you need</strong></p>${list(REQUIREMENTS)}`,
    datePosted: JOB.posted,
    hiringOrganization: {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: ORGANISATION_NAME,
      sameAs: SITE_URL,
      logo: `${SITE_URL}/icon-512x512.png`,
    },
    jobLocationType: 'TELECOMMUTE',
    applicantLocationRequirements: { '@type': 'Country', name: 'Pakistan' },
    directApply: true,
    url: `${SITE_URL}/careers`,
  }
}

const APPLY_BUTTON =
  'hover-btn inline-flex h-14 w-full items-center justify-center gap-3 rounded-sm bg-ember-500 px-8 font-data text-eyebrow font-bold uppercase tracking-[0.1em] text-ink-900 no-underline sm:w-auto'

export default function CareersPage() {
  return (
    <div className="min-h-screen bg-calico-50">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(jobPostingSchema()) }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: jsonLd(breadcrumbSchema([{ name: 'Home', path: '/' }, { name: JOB.title, path: '/careers' }])),
        }}
      />

      {/* 1. Hero */}
      <EditorialHero
        eyebrow="Careers · We're hiring"
        title={JOB.title}
        lede="Be the voice of UK Sofa Shop on WhatsApp, helping customers across the UK choose, order and look forward to their new sofa."
        breadcrumb={[{ label: 'Home', href: '/' }]}
        meta={
          <>
            <p className="m-0 font-data text-caption font-semibold uppercase tracking-[0.14em] text-calico-50">
              {JOB.terms}
            </p>
            <p className="m-0 mt-2 text-body-sm font-semibold text-ember-300">{JOB.openings}</p>
          </>
        }
      >
        <a href="#apply" className={APPLY_BUTTON}>
          Apply now
          <ArrowDown aria-hidden="true" className="h-4 w-4" />
        </a>
      </EditorialHero>

      {/* 2. About */}
      <section className="mx-auto max-w-shell px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <SectionHeading eyebrow="About us" heading="UK Sofa Shop" level="section" className="lg:mb-0" />
          <div className="flex flex-col gap-4 lg:pt-10">
            <p className="m-0 max-w-[60ch] text-lead leading-relaxed text-ink-700">
              We are a furniture shop in Blackburn, Lancashire, selling sofas, corner sofas, beds and
              mattresses across mainland Britain, with free delivery to most of it and payment on delivery.
            </p>
            <p className="m-0 max-w-[60ch] text-body leading-relaxed text-ink-500">
              Most customers talk to us on WhatsApp before they buy, so whoever is replying is, to them, the shop.
            </p>
          </div>
        </div>
      </section>

      {/* 3. The role */}
      <section className="bg-calico-100">
        <div className="mx-auto max-w-shell px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
          <SectionHeading
            eyebrow="The role"
            heading="What the job is"
            standfirst={`You will be the first person our customers talk to. Shifts follow UK time, and you can work from home. ${JOB.openings}`}
            level="section"
          />
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
            <RoleList title="What you will do" items={DUTIES} />
            <RoleList title="What you need" items={REQUIREMENTS} />
          </div>
        </div>
      </section>

      {/* 4. Apply */}
      <section id="apply" aria-labelledby="apply-heading" className="scroll-mt-24 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="mx-auto max-w-[44rem]">
          <p className="eyebrow m-0 flex items-center gap-3 text-ember-700">
            <span aria-hidden="true" className="block h-px w-8 bg-ember-500" />
            Apply
          </p>
          <h2 id="apply-heading" className="m-0 mt-2.5 font-display text-h2 font-semibold text-ink-900">
            Apply for this role
          </h2>
          <p className="m-0 mt-3 flex items-start gap-2 text-body-sm leading-relaxed text-ink-500">
            <MessageCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-ember-700" />
            It takes about ten minutes. There is a short writing test at the end - the same kind of
            message you would answer every day.
          </p>

          <div className="mt-6 overflow-hidden rounded-md border border-calico-300 bg-calico-50 shadow-e1">
            <div aria-hidden="true" className="h-[3px] bg-ember-500" />
            <div className="p-4 sm:p-8">
              <ApplicationForm />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

function RoleList({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <div className="rounded-md border border-calico-300 bg-calico-50 p-5 sm:p-6">
      <h3 className="m-0 font-display text-h3 font-semibold text-ink-900">{title}</h3>
      <ul className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
        {items.map(item => (
          <li key={item} className="flex items-start gap-3 text-body-sm leading-relaxed text-ink-700">
            <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-pill bg-ember-500/12">
              <Check className="h-3 w-3 text-ember-700" />
            </span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}
