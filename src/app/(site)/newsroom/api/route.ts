import config from '@payload-config'
import { getPayload } from 'payload'
import { z } from 'zod'
import { articleSchema, canPublish, deskArticleSchema, managesNews, slugify } from '@/news'
import { rewrite, RewriteError, suggestSEO } from '@/server/rewrite'
import { portalCategories } from '@/server/portal'
import { newsroomPost } from '@/server/newsroom'
import { articleHasText, escapeArticleHTML, richArticleValue } from '@/article-rich-text'
import { youtubeDescription } from '@/server/youtube-description'
import type { Post } from '@/payload-types'

const saveFields = { article: deskArticleSchema, publish: z.boolean(), aiAssisted: z.boolean() }

const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('rewrite'), source: z.string().trim().min(60).max(22000), category: articleSchema.shape.category.optional() }),
  z.object({ action: z.literal('seo'), source: z.string().trim().min(60).max(22000) }),
  z.object({ action: z.literal('youtube'), videoURL: z.string().trim().min(1).max(2048),
    description: z.string().trim().max(10000), title: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal('save'), ...saveFields, submissionId: z.uuid() }),
  z.object({ action: z.literal('edit'), ...saveFields, id: z.number().int().positive(), revision: z.string().max(40) }),
])

export async function POST(request: Request) {
  const requestURL = new URL(request.url)
  const expectedOrigin = process.env.ARKUS_ORIGIN ??
    `${requestURL.protocol}//${request.headers.get('host') ?? requestURL.host}`
  if (request.headers.get('origin') !== expectedOrigin) {
    return Response.json({ error: 'The request must originate from the ARKUS editor.' }, { status: 403 })
  }
  if (Number(request.headers.get('content-length')) > 650_000) {
    return Response.json({ error: 'The article exceeds the maximum length.' }, { status: 413 })
  }
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (!user) return Response.json({ error: 'Sign in to the newsroom first.' }, { status: 401 })

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({
    error: parsed.error.issues.some(issue => issue.path.includes('videoURL'))
      ? 'Enter a valid HTTP or HTTPS video URL.'
      : 'Check the title, summary, category, and article body.',
  }, { status: 422 })

  const input = parsed.data
  if (input.action === 'seo') {
    try {
      return Response.json({ seo: await suggestSEO(input.source) })
    } catch (error) {
      if (error instanceof RewriteError) return Response.json({ error: error.message }, { status: error.status })
      if (error instanceof z.ZodError) return Response.json({ error: 'SEO suggestions were incomplete. Try again.' }, { status: 502 })
      throw error
    }
  }
  const categories = await portalCategories()
  if (input.action === 'youtube') {
    try {
      const { source, url } = await youtubeDescription(input.videoURL, input.description, input.title)
      const article = await rewrite(source, categories, undefined, true)
      const html = article.body.split(/\n\s*\n/).map(part => `<p>${escapeArticleHTML(part)}</p>`).join('')
      const body = richArticleValue(html + `<p>Source: <a href="${url}">YouTube video description</a></p>`)
      return Response.json({ article: { ...article, body, checks: [
        ...article.checks, 'This draft uses the video description. Review the video and its claims before publishing.',
      ] } })
    } catch (error) {
      if (error instanceof RewriteError) return Response.json({ error: error.message }, { status: error.status })
      if (error instanceof z.ZodError) return Response.json({ error: 'AI returned an incomplete video draft. Try again.' }, { status: 502 })
      throw error
    }
  }
  const category = input.action === 'rewrite' ? input.category : input.article.category
  if (category && !categories.some(item => item.slug === category)) {
    return Response.json({ error: 'The category is no longer available.' }, { status: 422 })
  }
  if (input.action === 'rewrite') {
    try {
      return Response.json({ article: await rewrite(input.source, categories, input.category) })
    } catch (error) {
      if (error instanceof RewriteError) return Response.json({ error: error.message }, { status: error.status })
      if (error instanceof z.ZodError) return Response.json({ error: 'AI output was incomplete. Try again.' }, { status: 502 })
      throw error
    }
  }

  if (input.publish && !canPublish(user)) {
    return Response.json({ error: 'This account can save drafts. Ask an administrator for publishing access if needed.' }, { status: 403 })
  }
  if (input.publish && (!input.article.summary || !articleHasText(input.article.body))) {
    return Response.json({ error: 'Enter a summary and article body before publishing.' }, { status: 422 })
  }

  const { checks, author, seoTitle, seoDescription, ...article } = input.article
  if (author !== undefined && !managesNews(user)) {
    return Response.json({ error: 'Only editors and administrators can assign a reporter.' }, { status: 403 })
  }
  const assignee = author === user.id ? user : author === undefined ? undefined : await payload.findByID({
    collection: 'users', id: author, depth: 0, overrideAccess: true, disableErrors: true, select: { name: true, role: true },
  })
  if (author !== undefined && (!assignee || (author !== user.id && assignee.role !== 'reporter'))) {
    return Response.json({ error: 'The selected reporter account is unavailable.' }, { status: 422 })
  }
  const data = {
    ...article,
    aiAssisted: input.aiAssisted,
    reviewNotes: checks.join('\n'),
    _status: input.publish ? 'published' as const : 'draft' as const,
  }
  const result = (post: { id: number; slug: string; updatedAt: string; _status?: string | null; publishedAt?: string | null }) => {
    const published = post._status === 'published'
    const scheduled = published && Boolean(post.publishedAt && Date.parse(post.publishedAt) > Date.now())
    return Response.json({ id: post.id, revision: post.updatedAt, published, scheduled,
      url: published && !scheduled ? `/${post.slug}` : `/newsroom/${post.id}` })
  }
  const changes = (post?: Post) => {
    const oldAuthor = typeof post?.author === 'object' ? post.author?.id : post?.author
    const seo = post?.seo
    return {
      ...data,
      ...(assignee && assignee.id !== oldAuthor ? { author: assignee.id, byline: assignee.name } : {}),
      ...(seoTitle !== undefined || seoDescription !== undefined ? { seo: {
        ...seo, image: typeof seo?.image === 'object' ? seo.image?.id : seo?.image,
        title: seoTitle ?? seo?.title, description: seoDescription ?? seo?.description,
      } } : {}),
    }
  }

  if (input.action === 'edit') {
    try {
      const { post, published } = await newsroomPost(payload, user, input.id)
      if (!post) return Response.json({ error: 'The article was not found in this account’s newsroom.' }, { status: 404 })
      if (published && !canPublish(user)) return Response.json({ error: 'Contact an editor to change a published article.' }, { status: 403 })
      if (published && !input.publish) return Response.json({ error: 'Select Update article to save changes to a published article.' }, { status: 409 })
      if (post.updatedAt !== input.revision) return Response.json({ error: 'The article changed after you opened it. Copy your changes before reloading.' }, { status: 409 })
      return result(await payload.update({
        collection: 'posts', id: post.id, data: changes(post), draft: !input.publish, user, overrideAccess: false,
      }))
    } catch {
      return Response.json({ error: 'The changes were not saved. Your article is still in the editor.' }, { status: 500 })
    }
  }

  const findExisting = async () => (await payload.find({
    collection: 'posts', user, overrideAccess: false, depth: 0, limit: 1, draft: true,
    where: { and: [{ submissionId: { equals: input.submissionId } }, ...(!managesNews(user) ? [{ author: { equals: user.id } }] : [])] },
  })).docs[0]
  try {
    let post = await findExisting()
    if (post?._status !== 'published') {
      if (post) {
        post = await payload.update({ collection: 'posts', id: post.id, data: changes(post), draft: !input.publish, user, overrideAccess: false })
      } else {
        try {
          post = await payload.create({
            collection: 'posts', draft: !input.publish, user, overrideAccess: false,
            data: {
              author: user.id, ...changes(), submissionId: input.submissionId,
              slug: `${slugify(article.title).slice(0, 150).replace(/-+$/, '') || 'article'}-${input.submissionId.slice(0, 8)}`,
            },
          })
        } catch (error) {
          post = await findExisting()
          if (!post || (input.publish && post._status !== 'published')) throw error
        }
      }
    }

    return result(post)
  } catch {
    return Response.json({ error: 'Could not save the article. Your changes are still in the editor.' }, { status: 500 })
  }
}
