import { permanentRedirect } from 'next/navigation'
import { PublishedPage, publishedPageMetadata } from '@/components/PublishedPage'
import { pagePath } from '@/page-path'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return publishedPageMetadata(slug)
}

export default async function StaticPage({ params }: Props) {
  const { slug } = await params
  const path = pagePath(slug)
  if (path !== `/pages/${slug}`) permanentRedirect(path)
  return <PublishedPage slug={slug} />
}
