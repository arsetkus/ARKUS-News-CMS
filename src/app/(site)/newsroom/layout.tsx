import Link from 'next/link'
import type { ReactNode } from 'react'
import { Wordmark } from '@/components/Portal'
import { newsroomSession } from '@/server/newsroom'
import { NewsroomInstall } from '@/components/NewsroomInstall'

export const metadata = {
  title: 'Newsroom', robots: { index: false }, manifest: '/newsroom.webmanifest',
  appleWebApp: { capable: true, title: 'ARKUS Newsroom' }, icons: { apple: '/newsroom-icon-192.png' },
}

export default async function NewsroomLayout({ children }: { children: ReactNode }) {
  const { user } = await newsroomSession()
  return <>
    <header className="desk-topbar"><div className="wrap">
      <Link href="/" aria-label="ARKUS home"><Wordmark /></Link>
      {user && <nav className="desk-account-nav" aria-label="Newsroom menu">
        {user.role === 'admin' ? <Link className="outline-button" href="/admin">Admin dashboard</Link>
          : <Link className="outline-button" href="/newsroom/profile">Edit Profile</Link>}
        {(user.role === 'editor' || user.role === 'admin') && <Link className="outline-button" href="/admin/chatgpt-import">Import ChatGPT Article</Link>}
        <NewsroomInstall androidDownload={Boolean(process.env.ARKUS_ANDROID_APK)} />
        <Link className="outline-button" href="/admin/logout" prefetch={false}>Sign out</Link>
      </nav>}
    </div></header>
    <main className="wrap desk-main">{children}</main>
  </>
}
