import Link from 'next/link'
import { NewsCard, Portal } from '@/components/Portal'
import { searchPublishedPosts } from '@/server/posts'

type Props = { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }

export const dynamic = 'force-dynamic'
export const metadata = { title: 'News Search', robots: { index: false } }

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams
  const query = (typeof params.q === 'string' ? params.q : params.q?.[0] ?? '').slice(0, 120).trim()
  const terms = [...new Set(query.toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) ?? [])]
  const requestedPage = Number(params.page)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const result = terms.length ? await searchPublishedPosts(terms, page) : null
  const pageLink = (number: number) => `/search?${new URLSearchParams({ q: query, page: String(number) })}`

  return <Portal searchQuery={query}>
    <div className="section-rule"><h1>News Search</h1></div>
    {result ? <>
      <p className="search-count">{result.totalDocs.toLocaleString('en-US')} results for <strong>“{query}”</strong></p>
      {result.docs.length > 0 ? <div className="search-results">
        {result.docs.map(post => <NewsCard key={post.id} post={post} layout="row" />)}
      </div> : <p className="search-empty">{result.totalDocs > 0
        ? 'This results page is unavailable.'
        : 'No matching articles. Try a different keyword.'}</p>}
      {result.totalPages > 1 && <nav className="search-pagination" aria-label="Search results pages">
        {result.hasPrevPage && <Link className="outline-button" href={pageLink(Math.min(page - 1, result.totalPages))}>‹ Previous</Link>}
        {result.docs.length > 0 && <span>Page {page} of {result.totalPages}</span>}
        {result.hasNextPage && <Link className="outline-button" href={pageLink(page + 1)}>Next ›</Link>}
      </nav>}
    </> : <p className="search-empty">Enter a keyword to search for articles.</p>}
  </Portal>
}
