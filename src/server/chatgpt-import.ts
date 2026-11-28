import { createHash, timingSafeEqual } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { APIError, createLocalReq, type Payload, type Where } from 'payload'
import sharp from 'sharp'
import { z } from 'zod'
import { articleBodyLimit } from '@/article-body'
import { articleHasText, cleanArticleBody, richArticleValue } from '@/article-rich-text'
import { articleSummaryLimit } from '@/article-summary'
import { channels, formatKeywords } from '@/news'
import type { User } from '@/payload-types'

const maxImageBytes = 8 * 1024 * 1024
const maxJSONBytes = 512 * 1024
const maxRequestBytes = maxImageBytes + maxJSONBytes + 64 * 1024
const slug = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const shortText = (max: number) => z.string().trim().min(1).max(max)
const sourceURL = z.url({ protocol: /^https?$/ }).max(2048).refine(value => {
  const url = URL.parse(value)
  return Boolean(url && !url.username && !url.password)
}, 'Source URLs cannot contain credentials.')
const packageSchema = z.strictObject({
  schemaVersion: z.literal(1),
  externalId: z.string().regex(/^chatgpt:[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/),
  origin: z.strictObject({ platform: z.literal('chatgpt'), model: shortText(100).optional() }),
  title: shortText(500),
  slug: slug.refine(value => !['newsroom', 'contact', 'admin', 'api', 'category', 'search', 'pages', 'profile', 'sitemaps',
    'terms-conditions', 'in'].includes(value), 'This slug is reserved for a system page.'),
  summary: shortText(articleSummaryLimit),
  body: z.strictObject({ format: z.enum(['html', 'text']), content: shortText(articleBodyLimit) }),
  category: slug.max(80),
  tags: z.array(shortText(65).refine(value => !value.includes(','), 'Use a separate array entry for each tag.')).min(1).max(30)
    .refine(tags => tags.join(', ').length <= 320, 'Combined tags must be at most 320 characters.'),
  seo: z.strictObject({ title: shortText(120), description: shortText(320) }),
  sources: z.array(z.strictObject({ title: shortText(250), publisher: shortText(160), url: sourceURL })).min(1).max(30),
  verification: z.strictObject({ checkedAt: z.iso.datetime({ offset: true }), notes: shortText(2000).optional() }),
  illustration: z.strictObject({ filename: shortText(255), caption: shortText(500), alt: shortText(250) }),
})

const imageTypes: Record<string, { mime: string; extension: string }> = {
  jpeg: { mime: 'image/jpeg', extension: 'jpg' }, png: { mime: 'image/png', extension: 'png' },
  webp: { mime: 'image/webp', extension: 'webp' }, gif: { mime: 'image/gif', extension: 'gif' },
  heif: { mime: 'image/avif', extension: 'avif' },
}

const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

export function validImportToken(authorization: string, token = process.env.CHATGPT_IMPORT_TOKEN) {
  return Boolean(token && token.length >= 32 && authorization.startsWith('Bearer ') &&
    timingSafeEqual(Buffer.from(digest(authorization.slice(7))), Buffer.from(digest(token))))
}

export async function readBoundedBody(input: Request | Response, limit: number) {
  if (Number(input.headers.get('content-length')) > limit) throw new APIError('The import package is too large.', 413)
  const reader = input.body?.getReader()
  if (!reader) throw new APIError('The import package is empty.', 400)
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > limit) {
        void reader.cancel().catch(() => undefined)
        throw new APIError('The import package is too large.', 413)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks)
}

export async function readImportPackage(request: Request) {
  const contentType = request.headers.get('content-type') ?? ''
  if (!/^multipart\/form-data;/i.test(contentType)) throw new APIError('Send the JSON and illustration as multipart/form-data.', 415)
  const form = await new Response(new Uint8Array(await readBoundedBody(request, maxRequestBytes)), {
    headers: { 'Content-Type': contentType },
  }).formData().catch(() => null)
  if (!form || [...form.keys()].length !== 2 || form.getAll('article').length !== 1 || form.getAll('illustration').length !== 1) {
    throw new APIError('Choose one article JSON file and one illustration.', 422)
  }
  return validateImportPackage(form.get('article')!, form.get('illustration')!)
}

export async function validateImportPackage(article: string | File, image: string | File) {
  const jsonSize = typeof article === 'string' ? Buffer.byteLength(article) : article.size
  if (jsonSize > maxJSONBytes || typeof image === 'string' || image.size > maxImageBytes) {
    throw new APIError('Use a JSON file up to 512 KiB and an illustration up to 8 MiB.', 413)
  }
  let raw: unknown
  try { raw = JSON.parse(typeof article === 'string' ? article : await article.text()) } catch {
    throw new APIError('The article file must contain valid JSON.', 422)
  }
  const parsed = packageSchema.safeParse(raw)
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map(issue => issue.path.join('.') || 'struktur paket'))].slice(0, 8)
    throw new APIError(`Check these package fields: ${fields.join(', ')}.`, 422)
  }
  if (!image.size) throw new APIError('The illustration file is empty.', 422)
  const data = Buffer.from(await image.arrayBuffer())
  const imageInfo = await sharp(data, { limitInputPixels: 20_000_000 }).metadata().catch(() => null)
  const imageType = imageInfo && imageTypes[imageInfo.format]
  if (!imageType || !imageInfo.width || !imageInfo.height || (imageInfo.pages ?? 1) > 1 ||
    (imageInfo.format === 'heif' && imageInfo.compression !== 'av1')) {
    throw new APIError('Use a static JPEG, PNG, WebP, GIF, or AVIF image up to 20 megapixels.', 422)
  }
  const body = cleanArticleBody(parsed.data.body.format === 'html' ? richArticleValue(parsed.data.body.content) : parsed.data.body.content)
  if (!articleHasText(body) || body.length > articleBodyLimit) throw new APIError('The article body is empty or too long.', 422)
  const imageHash = digest(data)
  return {
    article: parsed.data, body, imageHash, packageHash: digest(JSON.stringify([parsed.data, imageHash])),
    file: { data, name: `chatgpt-${imageHash}.${imageType.extension}`, mimetype: imageType.mime, size: data.length },
  }
}

type ImportPackage = Awaited<ReturnType<typeof readImportPackage>>

let pendingImport: Promise<unknown> = Promise.resolve()

export async function importChatGPTArticle(payload: Payload, user: User, input: ImportPackage) {
  const nextImport = pendingImport.then(() => saveDraft(payload, user, input))
  pendingImport = nextImport.catch(() => undefined)
  return nextImport
}

async function saveDraft(payload: Payload, user: User, input: ImportPackage) {
  const req = await createLocalReq({ context: { chatgptImport: true }, user: { ...user, collection: 'users' } }, payload)
  let transactionID
  for (let attempt = 0; ; attempt++) {
    try {
      transactionID = await payload.db.beginTransaction()
      break
    } catch (error) {
      if (attempt >= 6 || !(error instanceof Error && error.message.includes('SQLITE_BUSY'))) throw error
      await delay(50 * (attempt + 1))
    }
  }
  if (!transactionID) throw new Error('The SQLite import transaction is unavailable.')
  req.transactionID = transactionID

  try {
    const { article, body, file, imageHash, packageHash } = input
    if (!channels.some(([channel]) => channel === article.category) && !(await payload.count({
      collection: 'categories', req, overrideAccess: false, where: { slug: { equals: article.category } },
    })).totalDocs) throw new APIError('Unknown article category.', 422)

    const lookup = { collection: 'posts' as const, req, depth: 0, pagination: false, limit: 2,
      select: { slug: true, _status: true, chatgptExternalId: true, chatgptImport: true } as const,
      // These lookups enforce site-wide uniqueness without exposing matching articles in the API response.
      overrideAccess: true,
      where: { or: [{ slug: { equals: article.slug } }, { chatgptExternalId: { equals: article.externalId } }] } as Where,
    }
    const { docs: current } = await payload.find(lookup)
    const { docs: latest } = await payload.find({ ...lookup, draft: true })
    const existing = current.find(post => post.chatgptExternalId === article.externalId)
    const latestDraft = latest.find(post => post.id === existing?.id)
    if ([...current, ...latest].some(post => post.slug === article.slug && post.id !== existing?.id)) {
      throw new APIError('Another article uses this slug.', 409)
    }
    if (existing && (existing._status !== 'draft' || latestDraft?._status !== 'draft')) {
      throw new APIError('This article is published or cannot be updated through import.', 409)
    }
    const previous = latestDraft?.chatgptImport as { packageHash?: string; importedAt?: string; editedAt?: string } | null
    const response = (id: number, slug: string, outcome: 'created' | 'updated' | 'unchanged') => ({
      id, slug, outcome, status: 'draft' as const, editorPath: `/admin/collections/posts/${id}`,
    })
    if (existing && previous?.packageHash === packageHash) {
      await payload.db.commitTransaction(transactionID)
      return response(existing.id, latestDraft?.slug ?? existing.slug, 'unchanged')
    }
    if (existing && (previous?.editedAt || existing.slug !== article.slug)) {
      throw new APIError('The draft was edited or its slug changed. Review changes manually.', 409)
    }

    const { docs: [savedImage] } = await payload.find({ collection: 'media', req, overrideAccess: false, depth: 0, limit: 1,
      where: { chatgptSha256: { equals: imageHash } }, select: { alt: true } })
    if (savedImage && savedImage.alt !== article.illustration.alt) {
      throw new APIError('The image already exists with different alt text. Match the alt text in the media library.', 409)
    }
    const filenameInUse = !savedImage && (await payload.count({ collection: 'media', req, overrideAccess: false,
      where: { filename: { equals: file.name } } })).totalDocs > 0
    // Reuse the same filesystem paths if a rolled-back attempt already wrote this exact file.
    const media = savedImage ?? await payload.create({ collection: 'media', req, overrideAccess: false, file,
      data: { alt: article.illustration.alt, chatgptSha256: imageHash }, depth: 0, overwriteExistingFiles: !filenameInUse })
    const now = new Date().toISOString()
    const data = {
      title: article.title, slug: article.slug, summary: article.summary, body, category: article.category,
      relatedKeywords: formatKeywords(article.tags), seo: article.seo, cover: media.id, coverCaption: article.illustration.caption,
      aiAssisted: true, reviewNotes: article.verification.notes ?? null, _status: 'draft' as const, publishedAt: null,
      chatgptImport: { origin: article.origin, sources: article.sources, verification: article.verification,
        illustrationFilename: article.illustration.filename, packageHash, importedAt: previous?.importedAt ?? now,
        lastImportedAt: now, importedBy: user.id },
    }
    const options = { collection: 'posts' as const, req, draft: true, overrideAccess: false, depth: 0, overrideLock: false }
    const post = existing
      ? await payload.update({ ...options, id: existing.id, data })
      : await payload.create({ ...options, data: { ...data, chatgptExternalId: article.externalId } })
    await payload.db.commitTransaction(transactionID)
    delete req.transactionID
    const persisted = await payload.findByID({ collection: 'posts', id: post.id, req, draft: true, depth: 0,
      overrideAccess: false, select: { _status: true, chatgptImport: true }, disableErrors: true })
    const metadata = persisted?.chatgptImport as { packageHash?: string } | undefined
    if (persisted?._status !== 'draft' || metadata?.packageHash !== packageHash) {
      throw new Error('Could not confirm the import after committing the transaction.')
    }
    return response(post.id, post.slug, existing ? 'updated' : 'created')
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID)
    throw error
  }
}
