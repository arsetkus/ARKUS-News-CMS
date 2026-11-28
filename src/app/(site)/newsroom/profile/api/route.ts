import { profileDetailsSchema, profileLink, profileLinks, whatsappNumber } from '@/profile-details'
import { newsroomSession } from '@/server/newsroom'
import { mediaRendition } from '@/server/portal'
import { provisionOwnProfile } from '@/server/profiles'

export async function POST(request: Request) {
  const url = new URL(request.url)
  const origin = process.env.ARKUS_ORIGIN ?? `${url.protocol}//${request.headers.get('host') ?? url.host}`
  if (request.headers.get('origin') !== origin) return Response.json({ error: 'The request must originate from this ARKUS installation.' }, { status: 403 })

  const { payload, user } = await newsroomSession()
  if (!user) return Response.json({ error: 'Sign in to the Newsroom first.' }, { status: 401 })
  const input = profileDetailsSchema.safeParse(await request.json().catch(() => null))
  if (!input.success) return Response.json({ error: 'Check the name, WhatsApp number, and profile links.' }, { status: 422 })

  const { name, bio, photo, whatsappPublic } = input.data
  const whatsapp = whatsappNumber(input.data.whatsapp)
  try {
    const id = await provisionOwnProfile(payload, user, name)
    if (id === undefined) throw new Error('Could not link the profile.')
    const links = Object.fromEntries(profileLinks.map(([field]) => [field, profileLink(input.data[field]) ?? null]))
    const profile = await payload.update({
      collection: 'profiles', id, depth: 1, overrideAccess: false,
      user: { ...user, profile: id },
      data: { name, bio, whatsapp: whatsapp ?? null, whatsappPublic: Boolean(whatsapp && whatsappPublic),
        ...(photo !== undefined ? { photo } : {}), ...links },
    })
    return Response.json({
      profileURL: profile.published ? `/profile/${profile.slug}` : null,
      photoURL: mediaRendition(profile.photo, 'thumbnail')?.url ?? null,
      whatsapp: profile.whatsapp ?? '',
      whatsappPublic: Boolean(profile.whatsappPublic),
    })
  } catch {
    return Response.json({ error: 'Could not save the profile. Try again.' }, { status: 500 })
  }
}
