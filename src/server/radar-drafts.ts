import { randomUUID } from 'node:crypto'
import { shortArticleSummary } from '@/article-summary'
import { z } from 'zod'
import { escapeArticleHTML, richArticleValue } from '@/article-rich-text'
import { aiArticleSchema, type DeskArticle, formatKeywords } from '@/news'
import { radarSourceURL, radarStorage, type RadarItem } from './radar'

const hosts = {
  'x.com': /^\/[^/]+\/status\/\d+/,
  'twitter.com': /^\/[^/]+\/status\/\d+/,
  'instagram.com': /^\/(p|reel)\/[^/]+/,
  'facebook.com': /\/(posts|videos|reel)\/[^/]+|^\/(share\/(p|v)\/[^/]+|permalink\.php|story\.php)/,
  'threads.net': /^\/@[^/]+\/post\/[^/]+/,
  'threads.com': /^\/@[^/]+\/post\/[^/]+/,
  'tiktok.com': /^\/@[^/]+\/video\/\d+/,
  'youtube.com': /^\/(watch|shorts\/[^/]+|post\/[^/]+)/,
  'youtu.be': /^\/[\w-]{11}$/,
  'bsky.app': /^\/profile\/[^/]+\/post\/[^/]+/,
} as Record<string, RegExp>

const sourceHost = (url: string) => new URL(url).hostname.replace(/^(?:www\.|m\.|mobile\.)/, '').toLowerCase()
const secureLink = radarSourceURL.refine(url => URL.canParse(url) && new URL(url).protocol === 'https:')

const verification = z.object({
  post: secureLink.refine(url => {
    if (!URL.canParse(url)) return false
    const pattern = hosts[sourceHost(url)]
    return pattern instanceof RegExp && pattern.test(new URL(url).pathname)
  }),
  confirmation: secureLink.refine(url => URL.canParse(url) && !Object.hasOwn(hosts, sourceHost(url))),
  author: z.string().trim().min(2).max(120),
  fact: z.string().trim().min(40).max(1400),
  checked: z.literal('on'),
})
export const radarVerification = z.discriminatedUnion('mode', [
  verification.extend({ mode: z.literal('attach'), batch: z.string().min(1).max(40),
    topic: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER) }),
  verification.extend({ mode: z.literal('new'), title: z.string().trim().min(8).max(300),
    region: z.enum(['regional', 'national']) }),
])

type VerifiedSocial = Omit<z.infer<typeof verification>, 'checked'> & {
  reviewer: number; verifiedAt: number
}
export type DraftSource = { title: string; url: string; publisher: string; evidence: string; kind: 'feed' | 'social' | 'confirmation' }
type DraftState = 'queued' | 'running' | 'review' | 'ready' | 'failed'
type DraftRow = { batch: string; topic: number; item: string; social: string | null; status: DraftState; note: string | null; article: string | null; lease: string; attempts: number }

export const radarAIResponse = aiArticleSchema.extend({
  supported: z.boolean(),
  sourcesUsed: z.array(z.number().int().positive()).max(7),
})

export function radarEvidence(item: RadarItem, social?: VerifiedSocial) {
  const sources: DraftSource[] = []
  const groups = new Set<string>()
  const domains = new Set<string>()
  for (const source of item.sources) {
    const publisher = source.publisher?.toLowerCase()
    const host = sourceHost(source.url)
    if (!publisher || !source.excerpt || source.excerpt.length < 45 || groups.has(publisher) ||
      domains.has(host) || Object.hasOwn(hosts, host)) continue
    sources.push({ ...source, publisher, evidence: source.excerpt, kind: 'feed' })
    groups.add(publisher)
    domains.add(host)
  }
  if (social) {
    const host = sourceHost(social.confirmation)
    const checked = { title: 'Independent confirmation · ' + host, url: social.confirmation,
      publisher: host, kind: 'confirmation' as const, evidence: social.fact }
    const duplicate = sources.findIndex(source => sourceHost(source.url) === host)
    if (duplicate >= 0) sources[duplicate] = checked
    else sources.push(checked)
    sources.push({ title: social.author, url: social.post, publisher: sourceHost(social.post), kind: 'social',
      evidence: social.fact })
  }
  return sources
}

export function checkedRadarArticle(result: z.infer<typeof radarAIResponse>, sources: DraftSource[]): DeskArticle | undefined {
  const selected = [...new Set(result.sourcesUsed)].map(index => sources[index - 1])
  if (!result.supported || selected.some(source => !source) || selected.length < 2 ||
    new Set(selected.map(source => source.publisher)).size < 2 ||
    (selected.some(source => source.kind === 'social') && !selected.some(source => source.kind === 'confirmation'))) return
  const paragraphs = result.body.split(/\n\s*\n/).map(paragraph => `<p>${escapeArticleHTML(paragraph)}</p>`).join('')
  const references = selected.map(source => `<li><a href="${escapeArticleHTML(source.url)}">${escapeArticleHTML(source.title)}</a></li>`).join('')
  return {
    title: result.title, summary: shortArticleSummary(result.summary), category: result.category, dateline: result.dateline,
    body: richArticleValue(paragraphs + '<h2>Sources</h2><ul>' + references + '</ul>'),
    relatedKeywords: formatKeywords(result.keywords), seoTitle: result.seoTitle, seoDescription: result.seoDescription,
    checks: [...result.checks, 'Check the draft against the original sources before publication.'],
  }
}

export function claimRadarDraft(now = Date.now()) {
  return radarStorage(db => {
    db.prepare("UPDATE radar_drafts SET status = 'failed', note = 'AI could not process the available evidence.' WHERE status = 'running' AND lease_until <= ? AND attempts >= 3").run(now)
    const row = db.prepare(`
      UPDATE radar_drafts SET status = 'running', lease = ?, lease_until = ?, attempts = attempts + 1
      WHERE rowid = (SELECT rowid FROM radar_drafts WHERE status = 'queued' AND next_try <= ?
        OR status = 'running' AND lease_until <= ? ORDER BY rowid LIMIT 1)
      RETURNING *
    `).get(randomUUID(), now + 120_000, now, now) as DraftRow | undefined
    if (!row) return
    return { ...row, item: JSON.parse(row.item) as RadarItem, social: row.social ? JSON.parse(row.social) as VerifiedSocial : undefined }
  })
}

export function finishRadarDraft(job: Pick<DraftRow, 'batch' | 'topic' | 'lease' | 'attempts'>, result: { article: DeskArticle } | { note: string; failed?: boolean }) {
  radarStorage(db => {
    const status = 'article' in result ? 'ready' : result.failed ? job.attempts >= 3 ? 'failed' : 'queued' : 'review'
    db.prepare(`UPDATE radar_drafts SET status = ?, article = ?, note = ?, next_try = ?, lease = NULL, lease_until = NULL
      WHERE batch = ? AND topic = ? AND lease = ?`)
      .run(status, 'article' in result ? JSON.stringify(result.article) : null, 'note' in result ? result.note : null,
        status === 'queued' ? Date.now() + 120_000 : 0, job.batch, job.topic, job.lease)
  })
}

export function radarDrafts() {
  return radarStorage(db => db.prepare(`
    SELECT batch, topic, status, note, article, social FROM radar_drafts ORDER BY rowid DESC LIMIT 300
  `).all().map(row => ({
    batch: String(row.batch), topic: Number(row.topic), status: row.status as DraftState, note: row.note as string | null,
    article: row.article ? JSON.parse(String(row.article)) as DeskArticle : undefined,
    social: row.social ? JSON.parse(String(row.social)) as VerifiedSocial : undefined,
  })))
}

export function getRadarDraft(batch: string, topic: number) {
  return radarStorage(db => {
    const row = db.prepare("SELECT article FROM radar_drafts WHERE batch = ? AND topic = ? AND status = 'ready'").get(batch, topic)
    return row?.article ? JSON.parse(String(row.article)) as DeskArticle : undefined
  })
}

export function recordRadarVerification(input: z.infer<typeof radarVerification>, reviewer: number) {
  return radarStorage(db => {
    const { post, confirmation, author, fact } = input
    const now = Date.now()
    const social: VerifiedSocial = { post, confirmation, author, fact, reviewer, verifiedAt: now }
    db.exec('BEGIN IMMEDIATE')
    try {
      const batch = input.mode === 'new' ? randomUUID() : input.batch
      const topic = input.mode === 'new' ? 1 : input.topic
      let item: RadarItem | undefined
      if (input.mode === 'new') {
        item = { id: topic, title: input.title, score: 0, region: input.region, sources: [{ title: author, url: post }] }
        db.prepare("INSERT INTO radar_jobs (id, kind, status, created, done, items) VALUES (?, 'social', 'complete', ?, ?, ?)")
          .run(batch, now, now, JSON.stringify([item]))
      } else {
        const job = db.prepare("SELECT items FROM radar_jobs WHERE id = ? AND status = 'complete'").get(batch)
        item = job ? (JSON.parse(String(job.items)) as RadarItem[]).find(entry => entry.id === topic) : undefined
        if (!item) { db.exec('ROLLBACK'); return false }
      }
      db.prepare(`INSERT INTO radar_drafts (batch, topic, item, social) VALUES (?, ?, ?, ?)
        ON CONFLICT(batch, topic) DO UPDATE SET social = excluded.social, status = 'queued', attempts = 0,
          next_try = 0, lease = NULL, lease_until = NULL, article = NULL, note = NULL
      `).run(batch, topic, JSON.stringify(item), JSON.stringify(social))
      db.exec('COMMIT')
      return true
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })
}
