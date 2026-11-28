import { DefaultTemplate } from '@payloadcms/next/templates'
import { Gutter } from '@payloadcms/ui'
import type { AdminViewServerProps } from 'payload'
import { managesNews } from '@/news'
import type { User } from '@/payload-types'
import { ChatGPTImportForm } from './ChatGPTImportForm'

export function ChatGPTImportLink({ user }: { user?: User | null }) {
  if (!managesNews(user)) return null
  return <a href="/admin/chatgpt-import" style={{ display: 'inline-block', paddingBlock: '0.9rem', fontWeight: 650 }}>
    Import ChatGPT Article
  </a>
}

export function ChatGPTImportView(props: AdminViewServerProps) {
  const { req, permissions, visibleEntities } = props.initPageResult
  return <DefaultTemplate {...props} req={req} permissions={permissions} visibleEntities={{ ...visibleEntities }}>
    <Gutter>
      <h1>Import ChatGPT Article</h1>
      {managesNews(req.user) ? <ChatGPTImportForm /> : <p>Import is available to editors and administrators.</p>}
    </Gutter>
  </DefaultTemplate>
}
