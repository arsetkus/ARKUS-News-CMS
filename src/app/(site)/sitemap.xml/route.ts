import { indexedPosts } from '@/server/posts'
import { absoluteURL } from '@/server/seo'
import { sitemapResponse, xmlEscape } from '@/server/sitemap'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { totalPages } = await indexedPosts(1)
  const routes = ['/news-sitemap.xml', '/sitemaps/portal', ...Array.from({ length: totalPages }, (_, index) => `/sitemaps/${index + 1}`)]
  return sitemapResponse('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    routes.map(route => `<sitemap><loc>${xmlEscape(absoluteURL(route))}</loc></sitemap>`).join('') + '</sitemapindex>')
}
