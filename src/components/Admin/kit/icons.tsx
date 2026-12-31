// The admin's icons by what they mean, so pages name a job rather than a drawing.
import {
  ArrowRight, BarChart3, Bell, Briefcase, Clapperboard, Compass, Ellipsis, Globe, House, Layers, Link2, ListChecks, LogOut, MessageCircle,
  Plus, Radio, Route, Search, SearchCheck, ShieldCheck, ShoppingBag, SlidersHorizontal, Sofa, Star, Store, Tags, Activity, Target, X, type LucideIcon,
} from 'lucide-react'

const ICONS = {
  home: House, tasks: ListChecks, orders: ShoppingBag, leads: MessageCircle, careers: Briefcase, source: SearchCheck,
  website: Globe, business: BarChart3, journeys: Route, conversions: Radio, google: Target, links: Link2,
  products: Sofa, categories: Tags, layers: Layers, reviews: Star, videos: Clapperboard, status: Activity, settings: SlidersHorizontal, access: ShieldCheck,
  more: Ellipsis, search: Search, bell: Bell, shop: Store, plus: Plus, close: X, next: ArrowRight, signout: LogOut, explore: Compass,
} satisfies Record<string, LucideIcon>
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  const Drawing = ICONS[name]
  return <Drawing aria-hidden="true" width={size} height={size} strokeWidth={1.9} className={className} />
}
