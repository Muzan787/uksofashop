// src/app/new-year/page.tsx (Run 11)
//
// The New Year offer page (26 Dec to 31 Jan): the same made-to-order ranges
// and the same one offer under its January spelling, NEWYEAR.
import type { Metadata } from 'next'
import { pageMetadata } from '@/utils/pageMetadata'
import { getShopSettings } from '@/utils/shopSettingsServer'
import SeasonalLanding from '@/components/Season/SeasonalLanding'
import { getMadeToOrderMembers } from '@/utils/seasonProducts'
import type { MainCollectionMember } from '@/utils/mainCollections'

export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: 'New Year sofa offer',
  description: 'Made-to-order sofas for the new year, built to your size. £50 off each made-to-order sofa with code NEWYEAR in your offer window, until 31 January 2027. Pay on delivery.',
  path: '/new-year',
})

export default async function NewYearPage() {
  const [settings, mto] = await Promise.all([getShopSettings(), getMadeToOrderMembers()])
  return <SeasonalLanding kind="new_year" settings={settings} members={mto.members as MainCollectionMember[]} />
}
