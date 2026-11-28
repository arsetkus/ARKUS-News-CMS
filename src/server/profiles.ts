import config from '@payload-config'
import { getPayload, type Payload } from 'payload'
import { cache } from 'react'
import { randomUUID } from 'node:crypto'
import { slugify } from '@/news'
import { profileID } from '@/profile-details'
import type { User } from '@/payload-types'

export const publicProfile = cache(async (slug: string) => {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'profiles', depth: 1, limit: 1, overrideAccess: false,
    where: { and: [{ published: { equals: true } }, { slug: { equals: slug } }] },
  })
  return docs[0]
})

export async function indexedProfiles() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'profiles', depth: 0, pagination: false, limit: 0, overrideAccess: false,
    select: { slug: true, updatedAt: true },
    where: { published: { equals: true } },
  })
  return docs
}

export async function ownProfile(payload: Payload, user: User) {
  const id = profileID(user.profile)
  return id === undefined ? null : payload.findByID({
    collection: 'profiles', id, depth: 1, user, overrideAccess: false, disableErrors: true,
  })
}

export async function provisionOwnProfile(payload: Payload, user: User, name: string) {
  const profile = profileID(user.profile)
  if (profile !== undefined) return profile

  const client = payload.db.drizzle.$client
  const base = (slugify(name) || 'reporter').slice(0, 80).replace(/-+$/, '') + '-' + user.id
  const exists = await client.execute({ sql: 'SELECT id FROM profiles WHERE slug = ?', args: [base] })
  const slug = exists.rows.length ? base + '-' + randomUUID().slice(0, 8) : base
  // Reserve and link the profile in one SQLite batch. A concurrent save uses the existing link.
  await client.batch([
    { sql: 'INSERT INTO profiles (name, slug, published) SELECT ?, ?, 1 FROM users WHERE id = ? AND profile_id IS NULL',
      args: [name, slug, user.id] },
    { sql: 'UPDATE users SET profile_id = (SELECT id FROM profiles WHERE slug = ?) WHERE id = ? AND profile_id IS NULL',
      args: [slug, user.id] },
  ], 'write')
  const account = await payload.findByID({ collection: 'users', id: user.id, depth: 0, user, overrideAccess: false })
  return profileID(account.profile)
}
