import { createHash } from 'node:crypto'
import config from '@payload-config'
import { getPayload } from 'payload'
import { unstable_cache } from 'next/cache'
import { cache } from 'react'
import { channels } from '@/news'
import type { Category, Media } from '@/payload-types'
import { publiclyAvailable, type AdPosition } from '@/portal.config'
import { popularPublishedPosts } from './post-views'
import { mgidScriptURL, mgidSidebarWidget } from '@/legacy-integrations'
import { mgidWidgetFromCode } from '@/mgid-code'

export const portalSettings = cache(async () => {
  const payload = await getPayload({ config })
  return payload.findGlobal({ slug: 'portal-settings', depth: 1, overrideAccess: false })
})

// Preview and production can share a build directory while using different databases.
const popularDatabase = createHash('sha256').update(process.env.DATABASE_URI || 'file:./data/arkus.db').digest('hex')

export const popularPosts = unstable_cache(async (period: 'all' | 'week') => {
  const payload = await getPayload({ config })
  return popularPublishedPosts(payload, period)
}, ['portal-popular-posts', popularDatabase], { revalidate: 60 })

type PortalCategory = Pick<Category, 'slug' | 'name' | 'description' | 'showInNav' | 'order' | 'seo'>

export const portalCategories = cache(async (): Promise<PortalCategory[]> => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({ collection: 'categories', depth: 1, pagination: false, limit: 0, overrideAccess: false })
  const all = new Map<string, PortalCategory>(channels.map(([slug, name], index) => [
    slug, { slug, name, showInNav: slug !== 'technology' && slug !== 'local', order: (index + 1) * 10 },
  ]))
  for (const category of docs) all.set(category.slug, category)
  return [...all.values()].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.name.localeCompare(b.name, 'en'))
})

export const categoryNames = cache(async () => Object.fromEntries((await portalCategories()).map(({ slug, name }) => [slug, name])))

export const publicPages = cache(async () => {
  const payload = await getPayload({ config })
  return (await payload.find({ collection: 'pages', depth: 0, pagination: false, limit: 0, sort: ['order', 'title'],
    select: { title: true, slug: true, showInNav: true, showInFooter: true, seo: { noIndex: true, canonical: true }, updatedAt: true },
    where: publiclyAvailable(), overrideAccess: false,
  })).docs
})

export const publicPage = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  return (await payload.find({ collection: 'pages', depth: 1, limit: 1,
    where: { and: [publiclyAvailable(), { slug: { equals: slug } }] }, overrideAccess: false,
  })).docs[0]
})

export function mediaImage(media?: Media | number | null) {
  return typeof media === 'object' && media?.url ? media : undefined
}

export function mediaRendition(media: Media | number | null | undefined, size: 'article' | 'thumbnail') {
  const asset = mediaImage(media)
  const rendition = asset?.sizes?.[size]
  return rendition?.url ? rendition : asset
}

export const adsensePublisher = cache(async () => {
  const settings = await portalSettings()
  return settings.adsenseEnabled && settings.adsensePublisher && /^ca-pub-\d{16}$/.test(settings.adsensePublisher)
    ? settings.adsensePublisher : undefined
})

const activeAds = cache(async () => {
  const settings = await portalSettings()
  if (!settings.adsEnabled) return []
  const publisher = await adsensePublisher()
  const payload = await getPayload({ config })
  const now = new Date().toISOString()
  const { docs } = await payload.find({
    collection: 'ads', depth: 1, sort: ['order', 'id'], pagination: false, limit: 0, overrideAccess: true,
    where: { and: [
      { enabled: { equals: true } },
      { or: [{ startsAt: { exists: false } }, { startsAt: { less_than_equal: now } }] },
      { or: [{ endsAt: { exists: false } }, { endsAt: { greater_than: now } }] },
    ] },
  })
  return docs.filter(ad => {
    if (ad.format === 'banner') return Boolean(mediaImage(ad.banner))
    if (ad.format === 'custom') return Boolean(mgidWidgetFromCode(ad.customCode))
    return publisher && ad.publisherId === publisher && Boolean(ad.slotId)
  })
})

export async function activeAd(position: AdPosition) {
  return (await activeAds()).find(ad => ad.position === position)
}

export async function showLegacyMgidSidebar() {
  const placements = await Promise.all([activeAd('sidebar-top'), activeAd('sidebar')])
  return !placements.some(ad => {
    const widget = ad?.format === 'custom' ? mgidWidgetFromCode(ad.customCode) : null
    return widget && widget.widgetId === mgidSidebarWidget && widget.scriptURL === mgidScriptURL
  })
}
