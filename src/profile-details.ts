import { z } from 'zod'

export const profileLinks = [
  ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['x', 'X'],
  ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['website', 'Website'],
] as const

export function profileLink(value?: string | null) {
  if (!value?.trim()) return undefined
  try {
    const url = new URL(value.trim())
    if (url.protocol === 'https:' && url.hostname && !url.username && !url.password) return url.href
  } catch {
    return undefined
  }
}

export function whatsappNumber(value?: string | null) {
  const phone = value?.trim().replace(/[\s().-]/g, '') || ''
  if (!phone) return undefined
  const international = phone.startsWith('00') ? '+' + phone.slice(2) : phone
  return /^\+[1-9]\d{7,14}$/.test(international) ? international : undefined
}

export function profileID(profile?: number | { id: number } | null) {
  return typeof profile === 'number' ? profile : profile?.id
}

const linkField = z.string().trim().max(500).refine(value => !value || Boolean(profileLink(value)), 'Enter a valid HTTPS URL.')

export const profileDetailsSchema = z.object({
  name: z.string().trim().min(1, 'Enter a public name.').max(100),
  bio: z.string().trim().max(800),
  whatsapp: z.string().trim().max(40).refine(value => !value || Boolean(whatsappNumber(value)), 'Enter a valid WhatsApp number.'),
  whatsappPublic: z.boolean(),
  instagram: linkField,
  facebook: linkField,
  x: linkField,
  tiktok: linkField,
  youtube: linkField,
  website: linkField,
  photo: z.number().int().positive().nullable().optional(),
}).strict()

export type ProfileDetails = z.infer<typeof profileDetailsSchema>
