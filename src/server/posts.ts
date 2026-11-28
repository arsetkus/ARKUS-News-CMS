import config from '@payload-config'
import { getPayload, type Where } from 'payload'
import type { Channel } from '@/news'
import type { Post } from '@/payload-types'
import { publiclyAvailable } from '@/portal.config'
import { newsVideo } from '@/news-video'

type PostFilter = { category?: Channel; slug?: string; excludeCategory?: Channel; excludeSlug?: string; excludeIds?: number[]; terms?: string[] }

const commonTitleWords = new Set([
  'about', 'after', 'also', 'amid', 'and', 'are', 'before', 'between', 'could', 'first',
  'for', 'from', 'had', 'has', 'have', 'into', 'last', 'more', 'new', 'over', 'said',
  'says', 'than', 'that', 'the', 'their', 'this', 'through', 'under', 'was', 'were',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'year',
])

const tokenize = (value: string) => value.toLocaleLowerCase('en-US').match(/[\p{L}\p{N}]+/gu) ?? []
const normalized = (value: string) => tokenize(value).join(' ')
const keywordList = (value?: string | null) => [...new Set((value ?? '').split(',').map(normalized).filter(Boolean))]
const allowsIndexing: Where = { or: [
  { 'seo.noIndex': { not_equals: true } }, { 'seo.noIndex': { exists: false } },
] }

async function findPublishedPosts(limit: number, filter: PostFilter, page?: number) {
  const payload = await getPayload({ config })
  const and: Where[] = [publiclyAvailable()]
  if (filter.category) and.push({ category: { equals: filter.category } })
  if (filter.slug) and.push({ slug: { equals: filter.slug } })
  if (filter.excludeCategory) and.push({ category: { not_equals: filter.excludeCategory } })
  if (filter.excludeSlug) and.push({ slug: { not_equals: filter.excludeSlug } })
  if (filter.excludeIds?.length) and.push({ id: { not_in: filter.excludeIds } })
  for (const term of filter.terms ?? []) {
    and.push({ or: [{ title: { contains: term } }, { summary: { contains: term } }, { body: { contains: term } }] })
  }
  return payload.find({
    collection: 'posts', overrideAccess: false, depth: 1, limit, page,
    sort: ['-publishedAt', '-id'], where: { and },
  })
}

export async function publishedPosts(limit: number, filter: PostFilter = {}): Promise<Post[]> {
  return (await findPublishedPosts(limit, filter)).docs
}

export async function publishedTopStory() {
  const payload = await getPayload({ config })
  const { docs: [post] } = await payload.find({
    collection: 'posts', depth: 1, limit: 1, pagination: false, overrideAccess: false,
    sort: ['-topStorySelectedAt', '-id'],
    where: { and: [publiclyAvailable(), { topStorySelectedAt: { exists: true } }] },
  })
  return post?.showInTopStory ? post : undefined
}

export function searchPublishedPosts(terms: string[], page: number) {
  return findPublishedPosts(12, { terms }, page)
}

export function publishedChannelPage(category: Channel, page: number) {
  return findPublishedPosts(48, { category }, page)
}

export async function latestVideoPosts(limit: number) {
  const payload = await getPayload({ config })
  const videos: Pick<Post, 'id' | 'slug' | 'title' | 'cover' | 'image' | 'publishedAt' | 'videoURL'>[] = []
  for (let page = 1; videos.length < limit; page++) {
    const { docs, hasNextPage } = await payload.find({
      collection: 'posts', overrideAccess: false, depth: 1, limit: 8, page,
      sort: ['-publishedAt', '-id'],
      select: { slug: true, title: true, cover: true, image: true, publishedAt: true, videoURL: true },
      where: { and: [publiclyAvailable(), { videoURL: { exists: true } }, { videoURL: { not_equals: '' } }] },
    })
    videos.push(...docs.filter(post => newsVideo(post.videoURL)))
    if (!hasNextPage) break
  }
  return videos.slice(0, limit)
}

export async function relatedPosts(post: Post) {
  const keywords = keywordList(post.relatedKeywords)
  const terms = (keywords.length ? keywords : [...new Set(tokenize(post.title))]
    .filter(word => word.length >= 3 && /\p{L}/u.test(word) && !commonTitleWords.has(word))).slice(0, 10)
  if (!terms.length) return []

  const anchors = new Set(terms.map(term => term.split(' ').reduce((longest, word) => word.length > longest.length ? word : longest)))
  const matches: Where[] = []
  for (const term of anchors) {
    matches.push({ relatedKeywords: { contains: term } }, { title: { contains: term } }, { summary: { contains: term } })
  }
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts', overrideAccess: false, depth: 1, limit: 48, sort: ['-publishedAt', '-id'],
    select: { title: true, slug: true, summary: true, category: true, relatedKeywords: true, cover: true, image: true, videoURL: true, publishedAt: true },
    where: { and: [publiclyAvailable(), { id: { not_equals: post.id } }, { or: matches }] },
  })

  return docs.map(candidate => {
    const tags = new Set(keywordList(candidate.relatedKeywords))
    const title = ' ' + normalized(candidate.title) + ' '
    const summary = ' ' + normalized(candidate.summary) + ' '
    const score = terms.reduce((total, term) => total + (tags.has(term) ? 12 : 0) +
      (title.includes(' ' + term + ' ') ? 6 : 0) + (summary.includes(' ' + term + ' ') ? 2 : 0), 0)
    return { candidate, score }
  }).filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || Number(b.candidate.category === post.category) - Number(a.candidate.category === post.category))
    .slice(0, 3)
    .map(({ candidate }) => candidate)
}

export async function indexedPosts(page: number) {
  const payload = await getPayload({ config })
  return payload.find({
    collection: 'posts', depth: 0, limit: 1000, page, overrideAccess: false, sort: 'id',
    select: { slug: true, updatedAt: true, seo: { canonical: true, noIndex: true } },
    where: { and: [publiclyAvailable(), allowsIndexing] },
  })
}

export async function indexedRecentNews() {
  const payload = await getPayload({ config })
  const since = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
  const { docs } = await payload.find({
    collection: 'posts', depth: 0, limit: 1000, pagination: false, overrideAccess: false,
    sort: ['-publishedAt', '-id'],
    select: { slug: true, title: true, publishedAt: true, seo: { canonical: true, noIndex: true } },
    where: { and: [publiclyAvailable(), allowsIndexing, { publishedAt: { greater_than_equal: since } }] },
  })
  return docs
}
