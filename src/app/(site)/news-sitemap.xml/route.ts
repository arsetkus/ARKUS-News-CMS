import { indexedRecentNews } from '@/server/posts'
import { absoluteURL, isCanonical } from '@/server/seo'
import { portalSettings } from '@/server/portal'
import { sitemapResponse, xmlEscape } from '@/server/sitemap'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [posts, settings] = await Promise.all([indexedRecentNews(), portalSettings()])
  const entries: string[] = []
  for (const { slug, title, publishedAt, seo } of posts) {
    const path = `/${slug}`
    if (!publishedAt || seo?.noIndex || !isCanonical(path, seo?.canonical)) continue
    entries.push([
      '<url>',
      `<loc>${xmlEscape(absoluteURL(path))}</loc>`,
      '<news:news>',
      `<news:publication><news:name>${xmlEscape(settings.siteName || 'ARKUS News CMS')}</news:name><news:language>en</news:language></news:publication>`,
      `<news:publication_date>${xmlEscape(publishedAt)}</news:publication_date>`,
      `<news:title>${xmlEscape(title)}</news:title>`,
      '</news:news>',
      '</url>',
    ].join(''))
  }
  return sitemapResponse([
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...entries,
    '</urlset>',
  ].join('\n'))
}
