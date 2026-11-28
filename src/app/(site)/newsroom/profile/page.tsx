import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ReporterProfileForm } from '@/components/ReporterProfileForm'
import { newsroomSession } from '@/server/newsroom'
import { ownProfile } from '@/server/profiles'
import { mediaRendition } from '@/server/portal'

export const dynamic = 'force-dynamic'

export default async function EditProfile() {
  const { payload, user } = await newsroomSession()
  if (!user) redirect('/admin/login?redirect=%2Fnewsroom%2Fprofile')
  const profile = await ownProfile(payload, user)
  return <>
    <header className="desk-heading">
      <Link className="text-button" href="/newsroom">← Newsroom</Link>
      <h1>Edit Profile</h1>
      <p>Your name, photo, bio, and social links appear on your public profile. You can choose whether to show your WhatsApp number.</p>
    </header>
    <ReporterProfileForm initial={{
      name: profile?.name || user.name.slice(0, 100), bio: profile?.bio ?? '', whatsapp: profile?.whatsapp ?? '',
      whatsappPublic: Boolean(profile?.whatsappPublic), instagram: profile?.instagram ?? '', facebook: profile?.facebook ?? '',
      x: profile?.x ?? '', tiktok: profile?.tiktok ?? '', youtube: profile?.youtube ?? '', website: profile?.website ?? '',
    }} initialPhoto={mediaRendition(profile?.photo, 'thumbnail')?.url ?? null}
      initialURL={profile?.published ? `/profile/${profile.slug}` : null} />
  </>
}
