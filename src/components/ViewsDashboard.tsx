import Link from 'next/link'
import type { Payload } from 'payload'
import type { User } from '@/payload-types'
import { topViewedPosts } from '@/server/post-views'
import styles from './ViewsDashboard.module.css'

const formatNumber = new Intl.NumberFormat('en-US')

export async function ViewsDashboard({ payload, user }: { payload: Payload; user?: User | null }) {
  if (!user) return null
  const periods = await topViewedPosts(payload, user)

  return <section className={styles.analytics} aria-labelledby="artikel-terpopuler">
    <header className={styles.heading}>
      <div>
        <h2 id="artikel-terpopuler">Most-read articles</h2>
        <p>New views by newsroom time zone</p>
      </div>
      <Link href="/admin/collections/posts">All articles</Link>
    </header>
    <div className={styles.periods}>
      {periods.map(({ period, label, posts }) => <section key={period} className={styles.panel} aria-label={label}>
        <h3>{label}</h3>
        {posts.length > 0 ? <ol>
          {posts.map(post => <li key={post.id}>
            <Link href={`/${post.slug}`}>{post.title}</Link>
            <span aria-label={`${formatNumber.format(post.views)} views`}>{formatNumber.format(post.views)}</span>
          </li>)}
        </ol> : <p>No views yet.</p>}
      </section>)}
    </div>
  </section>
}
