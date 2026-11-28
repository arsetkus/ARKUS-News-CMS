import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Desk } from '@/components/Desk'
import { canPublish } from '@/news'
import { newsroomReporters, newsroomSession } from '@/server/newsroom'
import { rewriteConfigured } from '@/server/rewrite'
import { portalCategories } from '@/server/portal'
import { radarInbox } from '@/server/radar'
import { getRadarDraft } from '@/server/radar-drafts'

export const dynamic = 'force-dynamic'

export default async function WriteNews({ searchParams }: { searchParams: Promise<{ radar?: string; batch?: string }> }) {
  const { payload, user } = await newsroomSession()
  if (!user) redirect('/admin/login?redirect=%2Fnewsroom%2Fwrite')
  const { radar, batch } = await searchParams
  if (user.role !== 'admin' && (radar !== undefined || batch !== undefined)) redirect('/newsroom/write')
  const [categories, reporters] = await Promise.all([portalCategories(), newsroomReporters(payload, user)])
  const topic = /^\d{1,16}$/.test(radar ?? '') ? Number(radar) : undefined
  const draft = topic && batch && /^[\w-]{1,40}$/.test(batch) ? getRadarDraft(batch, topic) : undefined
  if (batch && !draft) redirect('/newsroom/radar')
  const item = topic && !batch ? radarInbox().flatMap(job => job.items).find(entry => entry.id === topic) : undefined
  const suggestion = draft ? { title: draft.title, source: '', draft }
    : item ? { title: item.title, source: [item.title, ...item.sources.map(source => `${source.title}\n${source.url}`)].join('\n\n') }
      : undefined
  return <>
    <div className="desk-heading">
      <Link className="text-button" href="/newsroom">← Article list</Link>
      <h1>Write an article</h1>
    </div>
    <Desk publishAllowed={canPublish(user)} aiConfigured={await rewriteConfigured()} reporters={reporters} suggestion={suggestion}
      channels={categories.map(({ slug, name }) => [slug, name])} />
  </>
}
