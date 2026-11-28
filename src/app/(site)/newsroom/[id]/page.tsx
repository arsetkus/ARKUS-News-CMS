import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Desk } from '@/components/Desk'
import { canPublish, formatDate } from '@/news'
import { newsroomPost, newsroomReporters, newsroomSession } from '@/server/newsroom'
import { rewriteConfigured } from '@/server/rewrite'
import { mediaImage, mediaRendition, portalCategories } from '@/server/portal'
import { webURL } from '@/portal.config'
import { leadPhotoCaption } from '@/article-body'

export const dynamic = 'force-dynamic'

export default async function EditNews({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound()
  const { payload, user } = await newsroomSession()
  if (!user) redirect(`/admin/login?redirect=%2Fnewsroom%2F${id}`)
  const [{ post, published, publishedAt }, categories, reporters] = await Promise.all([
    newsroomPost(payload, user, Number(id)), portalCategories(), newsroomReporters(payload, user),
  ])
  if (!post) notFound()
  if (published && !canPublish(user)) redirect('/newsroom')
  const cover = mediaRendition(post.cover, 'thumbnail')?.url || post.image
  const scheduled = published && Boolean(publishedAt && Date.parse(publishedAt) > Date.now())

  return <>
    <div className="desk-heading">
      <Link className="text-button" href="/newsroom">← Article list</Link>
      <h1>Edit article</h1>
      <p>{scheduled ? `Scheduled for ${formatDate(publishedAt)}` : published ? 'Published article' : 'Draft'} · {post.byline || 'ARKUS Newsroom'}</p>
    </div>
    <Desk publishAllowed={canPublish(user)} aiConfigured={await rewriteConfigured()} reporters={reporters} currentByline={post.byline}
      channels={categories.map(({ slug, name }) => [slug, name])}
      initial={{
        id: post.id, revision: post.updatedAt, published, scheduled, url: published && !scheduled ? `/${post.slug}` : `/newsroom/${post.id}`,
        coverURL: webURL(cover) ? cover || undefined : undefined, aiAssisted: Boolean(post.aiAssisted),
        article: {
          title: post.title || '', summary: post.summary || '', body: post.body || '', dateline: post.dateline || '',
          category: post.category, relatedKeywords: post.relatedKeywords || '',
          seoTitle: post.seo?.title ?? '', seoDescription: post.seo?.description ?? '',
          author: reporters?.find(reporter => reporter.id === (typeof post.author === 'object' ? post.author?.id : post.author))?.id,
          coverCaption: leadPhotoCaption(post.coverCaption, mediaImage(post.cover)?.alt, post.title),
          showInTopStory: Boolean(post.showInTopStory),
          videoURL: post.videoURL ?? undefined,
          checks: post.reviewNotes?.split('\n').map(note => note.trim()).filter(Boolean) ?? [],
        },
      }} />
  </>
}
