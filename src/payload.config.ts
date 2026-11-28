import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { APIError, buildConfig, type CollectionConfig, type PayloadRequest, type Where } from 'payload'
import { canPublish, channels, managesNews, slugify } from './news'
import { articleSummaryLimit, shortArticleSummary } from './article-summary'
import { Ads, Categories, ContactMessages, Media, Pages, PortalSettings, Profiles, publiclyAvailable, seoField } from './portal.config'
import { postViewTotal } from './server/post-views'
import { articleBodyLimit } from './article-body'
import { articleHasText, cleanArticleBody, isRichArticle } from './article-rich-text'

const root = process.cwd()
mkdirSync(path.join(root, 'data'), { recursive: true })

const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'User', plural: 'Users' },
  auth: { maxLoginAttempts: 8, lockTime: 10 * 60 * 1000 },
  admin: { useAsTitle: 'name', group: 'Portal Settings', defaultColumns: ['name', 'role', 'profile'] },
  access: {
    admin: ({ req }) => Boolean(req.user && req.user.role !== 'chatgpt-import'),
    create: ({ req }) => req.user?.role === 'admin',
    read: ({ req }) => req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) => req.user?.role === 'admin' || (req.user ? { id: { equals: req.user.id } } : false),
    delete: ({ req }) => req.user?.role === 'admin',
  },
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true },
    { name: 'profile', label: 'Photo and public profile', type: 'relationship', relationTo: 'profiles', unique: true,
      access: { create: ({ req }) => req.user?.role === 'admin', update: ({ req }) => req.user?.role === 'admin' },
      admin: { description: 'Create or select a profile to manage the photo, bio, and public URL.' } },
    {
      name: 'role', label: 'Role', type: 'select', required: true, defaultValue: 'reporter',
      options: [{ value: 'admin', label: 'Admin' }, { value: 'editor', label: 'Editor' }, { value: 'reporter', label: 'Reporter' },
        { value: 'chatgpt-import', label: 'Import ChatGPT' }],
      access: {
        create: ({ req }) => req.user?.role === 'admin',
        update: ({ req }) => req.user?.role === 'admin',
      },
    },
    {
      name: 'publishNews', label: 'Can publish own articles', type: 'checkbox', defaultValue: false,
      access: { create: ({ req }) => req.user?.role === 'admin', update: ({ req }) => req.user?.role === 'admin' },
    },
  ],
  hooks: {
    beforeLogin: [({ user }) => {
      if (user.role === 'chatgpt-import') throw new APIError('Import accounts cannot sign in to the dashboard.', 403)
      return user
    }],
    beforeValidate: [async ({ data, operation, req }) => {
      if (data && operation === 'create' && !req.user) {
        const { totalDocs } = await req.payload.count({ collection: 'users', req, overrideAccess: true })
        if (totalDocs === 0) data.role = 'admin'
      }
      return data
    }],
  },
}

const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Article', plural: 'Articles' },
  admin: { group: 'Content', useAsTitle: 'title', defaultColumns: ['title', 'category', '_status', 'views', 'publishedAt'] },
  versions: { drafts: true, maxPerDoc: 20 },
  access: {
    create: ({ req }) => Boolean(req.user && (req.user.role !== 'chatgpt-import' || req.context.chatgptImport)),
    read: ({ req }) => {
      if (managesNews(req.user)) return true
      if (req.user?.role === 'chatgpt-import' && req.context.chatgptImport) return {
        and: [{ _status: { equals: 'draft' } }, { chatgptExternalId: { exists: true } }],
      }
      const visible = publiclyAvailable()
      return req.user ? { or: [visible, { author: { equals: req.user.id } }] } : visible
    },
    update: ({ req }) => {
      if (managesNews(req.user)) return true
      if (!req.user) return false
      const own: Where = { author: { equals: req.user.id } }
      if (req.user.role === 'chatgpt-import') return req.context.chatgptImport ? {
        and: [{ _status: { equals: 'draft' } }, { chatgptExternalId: { exists: true } }],
      } : false
      return canPublish(req.user) ? own : { and: [own, { _status: { equals: 'draft' } }] }
    },
    delete: ({ req }) => managesNews(req.user),
  },
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true, maxLength: 500 },
    { name: 'slug', type: 'text', required: true, unique: true, index: true,
      validate: (value: string | null | undefined) => Boolean(value && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && !['newsroom', 'contact', 'admin', 'api', 'category', 'search', 'pages', 'profile', 'sitemaps', 'terms-conditions'].includes(value)) || 'Use lowercase letters, numbers, and hyphens. System route names are reserved.',
    },
    { name: 'summary', label: 'Summary', type: 'textarea', required: true,
      admin: { description: `Summarize the main fact in one sentence, up to ${articleSummaryLimit} characters. The editor keeps the first sentence on save.` } },
    { name: 'relatedKeywords', label: 'Tags or related article keywords', type: 'text', maxLength: 320,
      admin: { description: 'Separate tags with commas. Leave blank to derive keywords from the title.' } },
    { name: 'dateline', label: 'Dateline', type: 'text' },
    { name: 'body', label: 'Article', type: 'textarea', required: true, maxLength: articleBodyLimit,
      admin: { components: { Field: '/components/ArticleBodyField#ArticleBodyField' } } },
    { name: 'category', label: 'Category', type: 'text', required: true, index: true,
      admin: { components: { Field: '/components/CategoryField#CategoryField' } },
      validate: async (value: string | null | undefined, { req }: { req: PayloadRequest }) => {
        if (!value) return 'Select an article category.'
        if (channels.some(([slug]) => slug === value)) return true
        const result = await req.payload.count({ collection: 'categories', req, where: { slug: { equals: value } } })
        return result.totalDocs > 0 || 'Unknown article category.'
      } },
    { name: 'author', label: 'Author account', type: 'relationship', relationTo: 'users',
      access: { create: ({ req }) => managesNews(req.user), update: ({ req }) => managesNews(req.user) } },
    { name: 'byline', label: 'Byline', type: 'text' },
    { name: 'cover', label: 'Image from the media library', type: 'upload', relationTo: 'media' },
    { name: 'coverCaption', label: 'Cover photo caption', type: 'textarea', maxLength: 500 },
    { name: 'image', label: 'Cover or archive image URL', type: 'text' },
    { name: 'videoURL', label: 'Video URL', type: 'text',
      admin: { description: 'Use a YouTube link, a direct public Reel link (facebook.com/reel/…), or a video file URL.' } },
    { name: 'publishedAt', label: 'Scheduled publication', type: 'date', index: true,
      admin: { date: { pickerAppearance: 'dayAndTime' }, description: 'Leave blank to publish immediately or choose a future time to schedule publication.' } },
    { name: 'showInTopStory', label: 'Show as Top Story', type: 'checkbox', defaultValue: false,
      admin: { description: 'The latest published selection replaces the current top story.' } },
    { name: 'topStorySelectedAt', type: 'date', index: true, admin: { hidden: true } },
    seoField(),
    { name: 'aiAssisted', label: 'AI assisted', type: 'checkbox' },
    { name: 'reviewNotes', label: 'Verification notes', type: 'textarea',
      access: { read: ({ req }) => Boolean(req.user) } },
    { name: 'submissionId', type: 'text', unique: true,
      access: { read: ({ req }) => Boolean(req.user), update: () => false }, admin: { hidden: true } },
    { name: 'chatgptExternalId', label: 'ChatGPT external ID', type: 'text', unique: true,
      access: { read: ({ req }) => managesNews(req.user) || req.user?.role === 'chatgpt-import',
        create: ({ req }) => req.context.chatgptImport === true, update: () => false },
      admin: { readOnly: true } },
    { name: 'chatgptImport', label: 'ChatGPT sources and import history', type: 'json',
      access: { read: ({ req }) => managesNews(req.user) || req.user?.role === 'chatgpt-import',
        create: ({ req }) => req.context.chatgptImport === true, update: ({ req }) => req.context.chatgptImport === true },
      admin: { readOnly: true } },
    { name: 'legacyId', label: 'Legacy article ID', type: 'number', unique: true, admin: { readOnly: true },
      access: { create: () => false, update: () => false } },
    { name: 'views', label: 'Views', type: 'number', virtual: true,
      admin: { readOnly: true, disableBulkEdit: true, disableListFilter: true },
      access: { read: ({ req }) => Boolean(req.user), create: () => false, update: () => false },
      hooks: { afterRead: [({ req, originalDoc }) => req.user && typeof originalDoc?.id === 'number'
        ? postViewTotal(req.payload, originalDoc.id) : undefined] } },
  ],
  hooks: {
    beforeValidate: [({ data, operation, req }) => {
      if (typeof data?.body === 'string') data.body = cleanArticleBody(data.body)
      if (data && operation === 'create') {
        data.slug = data.slug || slugify(data.title ?? '')
        if (req.user && !managesNews(req.user)) data.author = req.user.id
      }
      return data
    }],
    beforeChange: [({ data, originalDoc, operation, req }) => {
      if (req.context.chatgptImport) {
        if (operation === 'update' && (originalDoc?._status !== 'draft' || !originalDoc.chatgptExternalId || originalDoc.chatgptImport?.editedAt)) {
          throw new APIError('The draft has been reviewed or published. Review changes manually.', 409)
        }
        data._status = 'draft'
        data.publishedAt = null
      } else if (originalDoc?.chatgptExternalId) {
        data.chatgptExternalId = originalDoc.chatgptExternalId
        data.chatgptImport = { ...originalDoc.chatgptImport, editedAt: new Date().toISOString() }
        if ((data._status === 'published' || originalDoc._status === 'published') && !managesNews(req.user)) {
          throw new APIError('Only editors and administrators can publish imported articles or edit them after publication.', 403)
        }
      }
      if (typeof data.summary === 'string' && data.summary !== originalDoc?.summary) {
        data.summary = shortArticleSummary(data.summary)
      }
      if (req.user && !canPublish(req.user) && (data._status === 'published' || originalDoc?._status === 'published')) {
        throw new APIError('This account cannot publish articles.', 403)
      }
      if (data._status === 'published' && typeof data.body === 'string' && isRichArticle(data.body) && !articleHasText(data.body)) {
        throw new APIError('Enter the article body before publishing.', 422)
      }
      if (operation === 'create' && req.user) {
        data.author ??= req.user.id
        data.byline ??= req.user.name
      }
      if (data._status === 'published') data.publishedAt ??= originalDoc?.publishedAt ?? new Date().toISOString()
      const willPublish = (data._status ?? originalDoc?._status) === 'published'
      const selected = data.showInTopStory ?? originalDoc?.showInTopStory
      data.topStorySelectedAt = originalDoc?.topStorySelectedAt ?? null
      if (willPublish && selected && (!originalDoc?.showInTopStory || !data.topStorySelectedAt ||
        (data.publishedAt && data.publishedAt !== originalDoc?.publishedAt))) {
        const scheduledAt = Date.parse(data.publishedAt ?? originalDoc?.publishedAt ?? '')
        data.topStorySelectedAt = new Date(Math.max(Date.now(), Number.isFinite(scheduledAt) ? scheduledAt : 0)).toISOString()
      }
      return data
    }],
  },
}

const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  labels: { singular: 'Newsletter Subscriber', plural: 'Newsletter Subscribers' },
  admin: { group: 'Portal Settings', useAsTitle: 'email', defaultColumns: ['email', 'createdAt'] },
  access: {
    read: ({ req }) => req.user?.role === 'admin',
    create: ({ req }) => req.user?.role === 'admin',
    update: ({ req }) => req.user?.role === 'admin',
    delete: ({ req }) => req.user?.role === 'admin',
  },
  fields: [{ name: 'email', label: 'Email', type: 'email', required: true, unique: true }],
}

if (!process.env.PAYLOAD_SECRET) throw new Error('Set PAYLOAD_SECRET before running ARKUS.')

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET,
  csrf: process.env.ARKUS_ORIGIN
    ? [process.env.ARKUS_ORIGIN]
    : ['http://127.0.0.1:34128', 'http://localhost:34128'],
  db: sqliteAdapter({ client: { url: process.env.DATABASE_URI || 'file:./data/arkus.db' }, push: false, transactionOptions: {} }),
  sharp,
  admin: {
    user: 'users',
    meta: { titleSuffix: ' | ARKUS Newsroom', icons: [{ rel: 'icon', url: '/favicon.ico?v=arkus' }] },
    importMap: { baseDir: path.join(root, 'src') },
    components: {
      graphics: { Logo: '/components/AdminLogo#AdminLogo' },
      afterNavLinks: ['/components/DeskLink#DeskLink', '/components/ChatGPTImportView#ChatGPTImportLink'],
      beforeDashboard: ['/components/ViewsDashboard#ViewsDashboard'],
      views: {
        chatgptImport: { path: '/chatgpt-import', Component: '/components/ChatGPTImportView#ChatGPTImportView' },
      },
    },
  },
  collections: [Users, Profiles, Posts, Pages, Categories, Media, Subscribers, ContactMessages, Ads],
  globals: [PortalSettings],
  typescript: { outputFile: path.join(root, 'src', 'payload-types.ts') },
  graphQL: { disable: true },
})
