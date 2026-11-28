import config from '@payload-config'
import { headers } from 'next/headers'
import { getPayload, type Payload, type Where } from 'payload'
import { cache } from 'react'
import { managesNews } from '@/news'
import type { User } from '@/payload-types'

export async function newsroomReporters(payload: Payload, user: User) {
  if (!managesNews(user)) return undefined
  const { docs } = await payload.find({
    collection: 'users', overrideAccess: true, depth: 0, pagination: false, sort: 'name',
    where: { role: { equals: 'reporter' } }, select: { name: true },
  })
  return [{ id: user.id, name: user.name + ' (me)' }, ...docs]
}

export const newsroomSession = cache(async () => {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  return { payload, user }
})

export function newsroomScope(user: User): Where[] {
  return user.role === 'admin' ? [] : [{ author: { equals: user.id } }]
}

export async function newsroomPost(payload: Payload, user: User, id: number) {
  const options = {
    collection: 'posts' as const, user, overrideAccess: false, limit: 1, pagination: false,
    where: { and: [{ id: { equals: id } }, ...(managesNews(user) ? [] : newsroomScope(user))] },
  }
  const [latest, current] = await Promise.all([
    payload.find({ ...options, draft: true, depth: 1 }),
    payload.find({ ...options, draft: false, depth: 0, select: { _status: true, publishedAt: true } }),
  ])
  const post = latest.docs[0]
  const live = current.docs[0]
  return { post, published: live?._status === 'published' || post?._status === 'published',
    publishedAt: live?.publishedAt ?? post?.publishedAt }
}
