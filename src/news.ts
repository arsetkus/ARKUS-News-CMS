import { z } from 'zod'
import { articleBodyLimit } from './article-body'
import { newsVideo } from './news-video'

export const channels = [
  ['national', 'National'], ['politics', 'Politics'], ['business', 'Business'],
  ['law', 'Law'], ['community', 'Community'], ['technology', 'Technology'],
  ['sports', 'Sports'], ['culture', 'Culture'], ['local', 'Local News'], ['opinion', 'Opinion'],
] as const

export const articleSchema = z.object({
  title: z.string().trim().min(8).max(160),
  summary: z.string().trim().min(12).max(320),
  dateline: z.string().trim().max(80),
  body: z.string().trim().min(60).max(22000),
  category: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
})

export const seoSuggestionsSchema = z.object({
  keywords: z.array(z.string().trim().min(1).max(65)).min(1).max(8),
  seoTitle: z.string().trim().min(1).max(120),
  seoDescription: z.string().trim().min(1).max(320),
})

export const aiArticleSchema = articleSchema.extend({
  ...seoSuggestionsSchema.shape,
  checks: z.array(z.string().trim().min(1).max(350)).max(8),
})

export type ArticleInput = z.infer<typeof articleSchema>
export type AIArticle = z.infer<typeof aiArticleSchema>
export type SEOSuggestions = z.infer<typeof seoSuggestionsSchema>

export function formatKeywords(keywords: string[]) {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const tag of keywords.flatMap(keyword => keyword.split(',')).map(keyword => keyword.trim())) {
    const key = tag.toLocaleLowerCase('en-US')
    if (!tag || seen.has(key) || [...tags, tag].join(', ').length > 320) continue
    seen.add(key)
    tags.push(tag)
  }
  return tags.join(', ')
}
export type Channel = string

export const deskArticleSchema = z.object({
  title: z.string().trim().min(1).max(500),
  summary: z.string().trim().max(3000),
  dateline: z.string().trim().max(200),
  body: z.string().trim().max(articleBodyLimit),
  category: articleSchema.shape.category,
  relatedKeywords: z.string().trim().max(320).optional(),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(320).optional(),
  author: z.number().int().positive().optional(),
  cover: z.number().int().positive().optional(),
  coverCaption: z.string().trim().max(500).optional(),
  showInTopStory: z.boolean().optional(),
  videoURL: z.string().trim().max(2048).refine(value => !value || Boolean(newsVideo(value)), 'Enter a valid video URL.').optional(),
  checks: z.array(z.string().trim().min(1).max(2000)).max(40),
})

export type DeskArticle = z.infer<typeof deskArticleSchema>

export function managesNews(user?: { role?: string | null } | null) {
  return user?.role === 'admin' || user?.role === 'editor'
}

export function canPublish(user?: { role?: string | null; publishNews?: boolean | null } | null) {
  return managesNews(user) || user?.publishNews === true
}

export function slugify(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export function formatDate(date?: string | null) {
  return date ? new Intl.DateTimeFormat('en-US', {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(date)) : ''
}
