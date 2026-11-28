import type { Metadata } from 'next'
import { portalSettings, mediaImage, mediaRendition } from './portal'
import { webURL } from '@/portal.config'
import { defaultNewsImage } from '@/default-image'
import type { Post } from '@/payload-types'
import { youtubeThumbnail } from '@/news-video'
import { shortArticleSummary } from '@/article-summary'

export const publicOrigin = () => process.env.ARKUS_ORIGIN ?? 'http://127.0.0.1:34128'
export const absoluteURL = (path: string) => new URL(path, publicOrigin()).href

export async function pageMetadata({
  title, description, path, seo, image, post,
}: {
  title: string
  description?: string | null
  path: string
  seo?: Post['seo']
  image?: string | null
  post?: Post
}): Promise<Metadata> {
  const settings = await portalSettings()
  const name = settings.siteName || 'ARKUS News CMS'
  const displayTitle = seo?.title || title
  const summary = seo?.description || description || settings.seo?.description || 'News and reporting from ARKUS.'
  const canonical = seo?.canonical && webURL(seo.canonical) ? absoluteURL(seo.canonical) : absoluteURL(path)
  const socialImage = mediaImage(seo?.image)?.url || image || (post ? youtubeThumbnail(post.videoURL) || defaultNewsImage : mediaImage(settings.seo?.image)?.url)
  const images = socialImage && webURL(socialImage) ? [absoluteURL(socialImage)] : undefined

  return {
    title: path === '/' ? { absolute: displayTitle } : displayTitle,
    description: summary,
    alternates: { canonical },
    robots: seo?.noIndex ? { index: false, follow: true } : post ? { 'max-image-preview': 'large' } : undefined,
    openGraph: {
      title: displayTitle, description: summary, url: canonical, siteName: name, locale: 'en_US', images,
      ...(post ? { type: 'article', publishedTime: post.publishedAt ?? undefined, modifiedTime: post.updatedAt,
        authors: post.byline ? [post.byline] : undefined } : { type: 'website' }),
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title: displayTitle, description: summary, images },
  }
}

export function isCanonical(path: string, canonical?: string | null) {
  return !canonical || !webURL(canonical) || absoluteURL(canonical) === absoluteURL(path)
}

export function newsStructuredData(post: Post, siteName: string, category: string, logo?: string | null) {
  const original = mediaRendition(post.cover, 'article')?.url || post.image
  const image = original && webURL(original) ? original : youtubeThumbnail(post.videoURL) || defaultNewsImage
  const canonical = post.seo?.canonical
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    mainEntityOfPage: absoluteURL(canonical && webURL(canonical) ? canonical : `/${post.slug}`),
    headline: post.title,
    description: shortArticleSummary(post.summary),
    image: image && webURL(image) ? [absoluteURL(image)] : undefined,
    datePublished: post.publishedAt ?? undefined,
    dateModified: post.updatedAt,
    articleSection: category,
    author: post.byline ? { '@type': 'Person', name: post.byline } : { '@type': 'Organization', name: siteName },
    publisher: {
      '@type': 'Organization', name: siteName, url: absoluteURL('/'),
      logo: { '@type': 'ImageObject', url: absoluteURL(logo && webURL(logo) ? logo : '/arkus-logo.png') },
    },
    isAccessibleForFree: true,
    inLanguage: 'en-US',
  }
}
