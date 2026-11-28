import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { portalSettings } from '@/server/portal'
import { publicOrigin } from '@/server/seo'
import './site.css'

export async function generateMetadata(): Promise<Metadata> {
  const settings = await portalSettings()
  const name = settings.siteName || 'ARKUS News CMS'
  return { metadataBase: new URL(publicOrigin()), title: { default: name, template: `%s | ${name}` },
    description: settings.seo?.description || 'News and reporting from ARKUS.',
    icons: { icon: '/favicon.ico?v=arkus' } }
}

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>
}
