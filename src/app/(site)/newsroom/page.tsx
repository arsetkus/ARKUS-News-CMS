import Link from 'next/link'
import { redirect } from 'next/navigation'
import { canPublish, formatDate } from '@/news'
import { newsroomScope, newsroomSession } from '@/server/newsroom'
import { categoryNames } from '@/server/portal'

export const dynamic = 'force-dynamic'
type Props = { searchParams: Promise<{ q?: string; page?: string }> }

export default async function Newsroom({ searchParams }: Props) {
  const { payload, user } = await newsroomSession()
  if (!user) redirect('/admin/login?redirect=%2Fnewsroom')
  const params = await searchParams
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 120) : ''
  const requestedPage = Number(params.page)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const conditions = newsroomScope(user)
  if (query) conditions.push({ title: { contains: query } })
  const [result, labels] = await Promise.all([
    payload.find({
      collection: 'posts', user, overrideAccess: false, draft: true, depth: 0, limit: 20, page,
      sort: ['-updatedAt', '-id'],
      select: { title: true, slug: true, category: true, byline: true, _status: true, updatedAt: true, publishedAt: true },
      where: conditions.length ? { and: conditions } : undefined,
    }),
    categoryNames(),
  ])
  const pageLink = (value: number) => `/newsroom?${new URLSearchParams({ ...(query ? { q: query } : {}), page: String(value) })}`
  const editorial = user.role === 'admin'

  return <>
    <div className="desk-heading newsroom-heading">
      <div>
        <h1>Newsroom</h1>
        <p>{editorial ? 'Newsroom articles' : 'My articles'} · {user.name}</p>
      </div>
      <Link className="primary-button" href="/newsroom/write">New article</Link>
    </div>
    <section className="desk-panel" aria-labelledby="daftar-naskah">
      <div className="newsroom-toolbar">
        <h2 id="daftar-naskah">{editorial ? 'All articles' : 'My articles'}</h2>
        <form action="/newsroom" method="get" role="search" className="newsroom-search">
          <input name="q" type="search" aria-label="Search article titles" placeholder="Search article titles" maxLength={120} defaultValue={query} />
          <button type="submit" className="outline-button">Search</button>
        </form>
      </div>
      {result.docs.length === 0 ? <p className="desk-placeholder">
        {query ? 'No titles matched your search.' : 'There are no articles in this list yet.'}
      </p> : <ul className="newsroom-list">
        {result.docs.map(post => {
          const published = post._status === 'published'
          const scheduled = published && Boolean(post.publishedAt && Date.parse(post.publishedAt) > Date.now())
          const editable = !published || canPublish(user)
          return <li key={post.id}>
            <div>
              <div className="newsroom-meta">
                <span className="newsroom-status" data-status={scheduled ? 'scheduled' : published ? 'published' : 'draft'}>
                  {scheduled ? 'Scheduled' : published ? 'Published' : 'Draft'}
                </span>
                <span>{labels[post.category] || post.category}</span>
                {editorial && post.byline && <span>{post.byline}</span>}
              </div>
              <h3>{editable ? <Link href={`/newsroom/${post.id}`}>{post.title || 'Untitled'}</Link> : post.title}</h3>
              <time className="field-hint" dateTime={post.updatedAt}>Updated {formatDate(post.updatedAt)}</time>
            </div>
            {editable ? <Link className="outline-button" href={`/newsroom/${post.id}`} aria-label={`Edit ${post.title || 'untitled article'}`}>Edit</Link>
              : !scheduled && <Link className="outline-button" href={`/${post.slug}`}>Read</Link>}
          </li>
        })}
      </ul>}
      {result.totalPages > 1 && <nav className="search-pagination" aria-label="Article list pages">
        {result.hasPrevPage && <Link className="outline-button" href={pageLink(Math.min(page - 1, result.totalPages))}>Previous</Link>}
        <span>Page {page} of {result.totalPages}</span>
        {result.hasNextPage && <Link className="outline-button" href={pageLink(page + 1)}>Next</Link>}
      </nav>}
    </section>
  </>
}
