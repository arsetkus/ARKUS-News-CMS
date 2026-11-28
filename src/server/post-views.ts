import { newsroomTimeZone } from '@/server/newsroom-time'
import { sql } from '@payloadcms/db-sqlite'
import type { Payload } from 'payload'
import { managesNews } from '@/news'
import type { User } from '@/payload-types'

const newsroomDay = new Intl.DateTimeFormat('en-CA', { timeZone: newsroomTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
const publishedNow = sql`posts._status = 'published' AND (posts.published_at IS NULL OR datetime(posts.published_at) <= datetime('now'))`

function viewDay(date = new Date()) {
  const parts = newsroomDay.formatToParts(date)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

function daysBefore(day: string, days: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() - days)
  return date.toISOString().slice(0, 10)
}

export async function postViewTotal(payload: Payload, postId: number) {
  const result = await payload.db.drizzle.run(sql`SELECT SUM(views) AS total FROM post_view_counts WHERE post_id = ${postId}`)
  return Number(result.rows[0]?.total ?? 0)
}

export async function recordPostView(payload: Payload, postId: number) {
  await payload.db.drizzle.run(sql`
    INSERT INTO post_view_counts(post_id, day, views)
    SELECT id, ${viewDay()}, 1 FROM posts WHERE id = ${postId} AND ${publishedNow}
    ON CONFLICT(post_id, day) DO UPDATE SET views = views + 1
  `)
}

export async function seedLegacyPostViews(payload: Payload, totals: Record<number, number>) {
  await payload.db.drizzle.run(sql`
    INSERT INTO post_view_counts(post_id, day, views)
    SELECT posts.id, 'archive', history.value
    FROM json_each(${JSON.stringify(totals)}) AS history JOIN posts ON posts.legacy_id = CAST(history.key AS INTEGER)
    WHERE history.value > 0
    ON CONFLICT(post_id, day) DO UPDATE SET views = excluded.views
  `)
}

export async function popularPublishedPosts(payload: Payload, period: 'all' | 'week') {
  const today = viewDay()
  const range = period === 'week' ? sql`AND counts.day BETWEEN ${daysBefore(today, 6)} AND ${today}` : sql``
  const result = await payload.db.drizzle.run(sql`
    SELECT posts.id, posts.slug, posts.title, SUM(counts.views) AS views
    FROM post_view_counts AS counts JOIN posts ON posts.id = counts.post_id
    WHERE ${publishedNow} ${range}
    GROUP BY posts.id
    HAVING SUM(counts.views) > 0
    ORDER BY views DESC, posts.published_at DESC, posts.id DESC
    LIMIT 5
  `)
  return result.rows.map(row => ({
    id: Number(row.id), slug: String(row.slug), title: String(row.title), views: Number(row.views),
  }))
}

export async function topViewedPosts(payload: Payload, user: User) {
  const today = viewDay()
  const week = daysBefore(today, 6)
  const month = daysBefore(today, 29)
  const scope = managesNews(user) ? sql`` : sql`AND posts.author_id = ${user.id}`
  const result = await payload.db.drizzle.run(sql`
    SELECT posts.id, posts.slug, posts.title,
      SUM(CASE WHEN counts.day = ${today} THEN counts.views ELSE 0 END) AS today,
      SUM(CASE WHEN counts.day >= ${week} THEN counts.views ELSE 0 END) AS week,
      SUM(counts.views) AS month
    FROM post_view_counts AS counts JOIN posts ON posts.id = counts.post_id
    WHERE counts.day BETWEEN ${month} AND ${today} AND ${publishedNow} ${scope}
    GROUP BY posts.id
  `)
  const items = result.rows.map(row => ({
    id: Number(row.id), slug: String(row.slug), title: String(row.title),
    today: Number(row.today), week: Number(row.week), month: Number(row.month),
  }))
  return ([
    ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'Last 30 days'],
  ] as const).map(([period, label]) => ({
    period, label,
    posts: items.filter(item => item[period] > 0)
      .sort((a, b) => b[period] - a[period] || b.id - a.id)
      .slice(0, 5)
      .map(item => ({ id: item.id, slug: item.slug, title: item.title, views: item[period] })),
  }))
}
