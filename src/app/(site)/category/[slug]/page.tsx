import Link from 'next/link'
import { notFound } from 'next/navigation'
import { NewsCard, Portal } from '@/components/Portal'
import { publishedChannelPage } from '@/server/posts'
import { portalCategories } from '@/server/portal'
import { pageMetadata } from '@/server/seo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string | string[] }> }

function pageNumber(value?: string | string[]) {
  if (value === undefined) return 1
  if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value)) notFound()
  return Number(value)
}

function channelPath(slug: string, page: number) {
  return `/category/${slug}${page === 1 ? '' : `?page=${page}`}`
}

export async function generateMetadata({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const page = pageNumber(query.page)
  const category = (await portalCategories()).find(category => category.slug === slug)
  if (!category) notFound()
  return pageMetadata({
    title: page === 1 ? category.name : `${category.name} - Page ${page}`, description: category.description,
    path: channelPath(slug, page), seo: page === 1 ? category.seo : { ...category.seo, title: undefined, canonical: undefined },
  })
}

export default async function ChannelPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const page = pageNumber(query.page)
  const category = (await portalCategories()).find(category => category.slug === slug)
  if (!category) notFound()
  const { docs: posts, totalPages, hasNextPage } = await publishedChannelPage(slug, page)
  if (page > 1 && page > totalPages) notFound()
  return <Portal currentChannel={slug}>
    <div className="section-rule"><h1>{category.name}</h1></div>
    {category.description && <p className="standfirst">{category.description}</p>}
    {posts.length ? <div className="story-grid">{posts.map(post => <NewsCard key={post.id} post={post} />)}</div>
      : <p className="empty-state">This section has no published articles yet.</p>}
    {totalPages > 1 && <nav className="search-pagination" aria-label="Section pages">
      {page > 1 && <Link href={channelPath(slug, page - 1)}>← Previous</Link>}
      <span>Page {page} of {totalPages}</span>
      {hasNextPage && <Link href={channelPath(slug, page + 1)}>Next →</Link>}
    </nav>}
  </Portal>
}
