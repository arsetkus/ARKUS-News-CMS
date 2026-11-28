import { notFound } from 'next/navigation'
import { Portal } from '@/components/Portal'
import { mediaRendition } from '@/server/portal'
import { publicProfile } from '@/server/profiles'
import { pageMetadata } from '@/server/seo'
import { profileLink, profileLinks, whatsappNumber } from '@/profile-details'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const profile = await publicProfile(slug)
  if (!profile) notFound()
  return pageMetadata({
    title: profile.name, description: profile.bio, path: `/profile/${profile.slug}`,
    image: mediaRendition(profile.photo, 'article')?.url,
  })
}

export default async function ProfilePage({ params }: Props) {
  const { slug } = await params
  const profile = await publicProfile(slug)
  if (!profile) notFound()

  const photo = mediaRendition(profile.photo, 'thumbnail')
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('')
  const whatsapp = profile.whatsappPublic ? whatsappNumber(profile.whatsapp) : undefined
  const links: { href: string; label: string }[] = profileLinks.flatMap(([key, label]) => {
    const href = profileLink(profile[key])
    return href ? [{ href, label }] : []
  })
  if (whatsapp) links.unshift({ href: `https://wa.me/${whatsapp.slice(1)}`, label: 'WhatsApp' })

  return <Portal layout="page">
    <section className="public-profile" aria-labelledby="nama-profil">
      {photo?.url
        ? <img className="public-profile-photo" src={photo.url} alt={`Photo of ${profile.name}`} width="136" height="136" />
        : <span className="public-profile-photo public-profile-initials" aria-hidden="true">{initials}</span>}
      <div>
        <h1 id="nama-profil">{profile.name}</h1>
        {profile.bio && <p>{profile.bio}</p>}
        {links.length > 0 && <ul className="profile-contact-links">
          {links.map(({ href, label }) => <li key={label}><a href={href} rel="me nofollow">{label}</a></li>)}
        </ul>}
      </div>
    </section>
  </Portal>
}
