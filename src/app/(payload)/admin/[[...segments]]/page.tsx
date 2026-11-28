import config from '@payload-config'
import { RootPage, generatePageMetadata } from '@payloadcms/next/views'
import { redirect } from 'next/navigation'
import { newsroomSession } from '@/server/newsroom'
import { importMap } from '../importMap'

type Props = {
  params: Promise<{ segments: string[] }>
  searchParams: Promise<Record<string, string | string[]>>
}

export const generateMetadata = ({ params, searchParams }: Props) => generatePageMetadata({ config, params, searchParams })

const accountRoutes = new Set(['login', 'logout', 'logout-inactivity', 'forgot', 'reset', 'verify'])

export default async function Page({ params, searchParams }: Props) {
  const { segments } = await params
  if (!accountRoutes.has(segments?.[0] ?? '')) {
    const { user } = await newsroomSession()
    const editorialView = segments?.[0] === 'chatgpt-import' ||
      (segments?.[0] === 'collections' && segments[1] === 'posts')
    if (user && user.role !== 'admin' && !(user.role === 'editor' && editorialView)) redirect('/newsroom')
  }
  return RootPage({ config, params, searchParams, importMap })
}
