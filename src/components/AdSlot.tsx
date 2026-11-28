import { activeAd, mediaImage, mediaRendition } from '@/server/portal'
import { webURL, type AdPosition } from '@/portal.config'
import { Adsense } from './Adsense'
import { MgidWidget } from './MgidSidebar'
import { mgidWidgetFromCode } from '@/mgid-code'

export async function AdSlot({ position, className }: { position: AdPosition; className?: string }) {
  const ad = await activeAd(position)
  if (!ad) return null
  const banner = mediaImage(ad.banner)
  let content
  if (ad.format === 'banner' && banner) {
    const rendition = position === 'sidebar-top' ? mediaRendition(banner, 'thumbnail') ?? banner : banner
    const image = <img src={rendition.url!} alt={banner.alt} width={rendition.width ?? undefined} height={rendition.height ?? undefined} loading="lazy" />
    content = ad.destination && webURL(ad.destination) ? <a href={ad.destination} rel="sponsored">{image}</a> : image
  } else if (ad.format === 'custom') {
    const widget = mgidWidgetFromCode(ad.customCode)
    if (widget) content = <MgidWidget {...widget} />
  } else if (ad.format === 'adsense' && ad.publisherId && ad.slotId) {
    content = <Adsense key={ad.id} publisher={ad.publisherId} slot={ad.slotId} />
  }
  return content ? <aside className={className ? `ad-slot ${className}` : 'ad-slot'}
    data-ad-position={position} aria-label="Ads"><small>Ads</small>{content}</aside> : null
}
