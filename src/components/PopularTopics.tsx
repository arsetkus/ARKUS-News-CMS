import Link from 'next/link'
import { popularPosts } from '@/server/portal'

const number = new Intl.NumberFormat('en-US')

export async function PopularTopics({ period }: { period: 'all' | 'week' }) {
  const posts = await popularPosts(period)
  if (!posts.length) return null

  const weekly = period === 'week'
  const headingId = weekly ? 'topik-pilihan' : 'topik-populer'
  return <section className={`popular-topics ${weekly ? 'sidebar-topics' : 'footer-topics'}`} aria-labelledby={headingId}>
    {weekly ? <>
      <div className="section-rule"><h2 id={headingId}>Trending Stories</h2></div>
      <p>Last 7 days</p>
    </> : <h2 id={headingId}>Most Read</h2>}
    <ol>
      {posts.map(post => <li key={post.id}>
        <Link href={`/${post.slug}`}>{post.title}</Link>
        <small>{number.format(post.views)} views</small>
      </li>)}
    </ol>
  </section>
}
