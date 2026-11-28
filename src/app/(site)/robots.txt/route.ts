import { absoluteURL } from '@/server/seo'

export const dynamic = 'force-dynamic'

export function GET() {
  return new Response([
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /newsroom',
    'Disallow: /search',
    'Sitemap: ' + absoluteURL('/sitemap.xml'),
    'Sitemap: ' + absoluteURL('/news-sitemap.xml'),
    '',
  ].join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
