import { indexedPosts } from '@/server/posts'
import { portalCategories, portalSettings, publicPages } from '@/server/portal'
import { indexedProfiles } from '@/server/profiles'
import { absoluteURL, isCanonical } from '@/server/seo'
import { sitemapResponse, xmlEscape } from '@/server/sitemap'
import { pagePath } from '@/page-path'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ section: string }> }) {
  const { section } = await params
  const entries: { path: string; updatedAt?: string; seo?: { noIndex?: boolean | null; canonical?: string | null } | null }[] = []
  if (section === 'portal') {
    const [settings, categories, pages, profiles] = await Promise.all([
      portalSettings(), portalCategories(), publicPages(), indexedProfiles(),
    ])
    entries.push({ path: '/', seo: settings.seo },
      ...categories.map(category => ({ path: `/category/${category.slug}`, seo: category.seo })),
      ...pages.map(page => ({ path: pagePath(page.slug), seo: page.seo, updatedAt: page.updatedAt })),
      ...profiles.map(profile => ({ path: `/profile/${profile.slug}`, updatedAt: profile.updatedAt })))
  } else {
    const page = Number(section)
    if (!/^\d+$/.test(section) || !Number.isSafeInteger(page) || page < 1) return new Response(null, { status: 404 })
    const result = await indexedPosts(page)
    if (page > result.totalPages) return new Response(null, { status: 404 })
    entries.push(...result.docs.map(post => ({ path: `/${post.slug}`, seo: post.seo, updatedAt: post.updatedAt })))
  }
  return sitemapResponse('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    entries.filter(({ path, seo }) => !seo?.noIndex && isCanonical(path, seo?.canonical))
      .map(({ path, updatedAt }) => `<url><loc>${xmlEscape(absoluteURL(path))}</loc>${updatedAt ? `<lastmod>${xmlEscape(updatedAt)}</lastmod>` : ''}</url>`).join('') +
    '</urlset>')
}
