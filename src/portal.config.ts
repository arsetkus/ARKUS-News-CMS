import path from 'node:path'
import { APIError, type Access, type CollectionConfig, type Field, type GlobalConfig, type Where } from 'payload'
import { managesNews, slugify } from './news'
import { mgidWidgetFromCode } from './mgid-code'
import { profileID, profileLink, profileLinks, whatsappNumber } from './profile-details'
import { editorialPageSlug } from './page-path'

const mediaResize = { fit: 'inside', withoutEnlargement: true } as const
const renditionName = ({ originalName, sizeName, extension }: {
  originalName: string; sizeName: string; extension: string
}) => `${originalName}-${sizeName}.${extension}`

export const adminOnly: Access = ({ req }) => req.user?.role === 'admin'
export const editorial: Access = ({ req }) => managesNews(req.user)
const publicRead: Access = () => true

export function publiclyAvailable(): Where {
  return { and: [
    { _status: { equals: 'published' } },
    { or: [{ publishedAt: { less_than_equal: new Date().toISOString() } }, { publishedAt: { exists: false } }] },
  ] }
}

export function webURL(value?: string | null) {
  if (!value || /[\s\\]/.test(value)) return false
  if (value.startsWith('/') && !value.startsWith('//')) return true
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}

const optionalURL = (value?: string | null) => !value || webURL(value) || 'Enter an HTTP or HTTPS URL or a local path beginning with /.'
const validateSlug = (value?: string | null) => Boolean(value && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) || 'Use lowercase letters, numbers, and hyphens.'
const order: Field = { name: 'order', label: 'Display order', type: 'number', min: 0, defaultValue: 100 }
const navVisible: Field = { name: 'showInNav', label: 'Show in the top navigation', type: 'checkbox', defaultValue: false }
const footerVisible: Field = { name: 'showInFooter', label: 'Show in the footer', type: 'checkbox', defaultValue: false }
const postDate: Field = { name: 'publishedAt', label: 'Scheduled publication', type: 'date', admin: {
  date: { pickerAppearance: 'dayAndTime' },
  description: 'Leave blank to publish immediately or choose a future time to schedule publication.',
} }

export function seoField(): Field {
  return { name: 'seo', label: 'SEO', type: 'group', fields: [
    { name: 'title', label: 'SEO title', type: 'text', maxLength: 120 },
    { name: 'description', label: 'SEO description', type: 'textarea', maxLength: 320 },
    { name: 'image', label: 'Social sharing image', type: 'upload', relationTo: 'media' },
    { name: 'canonical', label: 'Canonical URL', type: 'text', validate: optionalURL },
    { name: 'noIndex', label: 'Hide from search engines', type: 'checkbox', defaultValue: false },
  ] }
}

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Category', plural: 'Categories' },
  admin: { group: 'Content', useAsTitle: 'name', defaultColumns: ['name', 'slug', 'showInNav', 'order'] },
  access: { read: publicRead, create: editorial, update: editorial, delete: editorial },
  defaultSort: 'order',
  fields: [
    { name: 'name', label: 'Category name', type: 'text', required: true, maxLength: 80 },
    { name: 'slug', type: 'text', required: true, unique: true, maxLength: 80, validate: validateSlug, admin: { description: 'Permanent URL slug. Leave blank to generate it from the category name.' } },
    { name: 'description', label: 'Section description', type: 'textarea', maxLength: 500 },
    navVisible, order, seoField(),
  ],
  hooks: {
    beforeValidate: [({ data, operation }) => operation === 'create' && data ? { ...data, slug: data.slug || slugify(data.name ?? '') } : data],
    beforeChange: [({ data, originalDoc, operation }) => {
      if (operation === 'update' && data.slug !== undefined && data.slug !== originalDoc?.slug) throw new APIError('Category slugs are permanent.', 400)
      return data
    }],
    beforeDelete: [async ({ id, req }) => {
      const category = await req.payload.findByID({ collection: 'categories', id, req, depth: 0 })
      const [posts, versions] = await Promise.all([
        req.payload.count({ collection: 'posts', req, where: { category: { equals: category.slug } } }),
        req.payload.findVersions({ collection: 'posts', req, limit: 1, depth: 0, where: { 'version.category': { equals: category.slug } } }),
      ])
      if (posts.totalDocs || versions.docs.length) throw new APIError('This category is used by articles or revisions. You can hide it from navigation.', 400)
    }],
  },
}

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Pages' },
  admin: { group: 'Content', useAsTitle: 'title', defaultColumns: ['title', 'slug', '_status', 'publishedAt'] },
  access: { read: ({ req }) => managesNews(req.user) || publiclyAvailable(), create: editorial, update: editorial, delete: editorial },
  versions: { drafts: true, maxPerDoc: 20 },
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true, maxLength: 160 },
    { name: 'slug', type: 'text', required: true, unique: true, maxLength: 100, validate: validateSlug, admin: { description: 'Pages use /pages/slug. The contact page uses /contact.' } },
    { name: 'body', label: 'Page content', type: 'textarea', required: true,
      admin: { components: { Field: '/components/ArticleBodyField#ArticleBodyField' } } },
    { name: 'image', label: 'Cover image', type: 'upload', relationTo: 'media' },
    postDate, navVisible, footerVisible, order, seoField(),
  ],
  hooks: {
    beforeValidate: [({ data, operation }) => operation === 'create' && data ? { ...data, slug: data.slug || slugify(data.title ?? '') } : data],
    beforeChange: [({ data, originalDoc }) => {
      if (originalDoc?.slug === editorialPageSlug && data.slug !== undefined && data.slug !== editorialPageSlug) {
        throw new APIError('The contact page slug is reserved for /contact.', 400)
      }
      if (data._status === 'published') data.publishedAt ??= originalDoc?.publishedAt ?? new Date().toISOString()
      return data
    }],
  },
}

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Media', plural: 'Media Library' },
  admin: { group: 'Content', useAsTitle: 'alt' },
  access: { read: publicRead, create: ({ req }) => Boolean(req.user && (req.user.role !== 'chatgpt-import' || req.context.chatgptImport)), update: editorial, delete: editorial },
  upload: {
    staticDir: path.resolve(/* turbopackIgnore: true */ process.env.ARKUS_MEDIA_DIR || 'data/media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
    constructorOptions: { limitInputPixels: 70_000_000 },
    resizeOptions: { ...mediaResize, width: 1600, height: 1600 },
    imageSizes: [
      { name: 'article', ...mediaResize, width: 1440, height: 1440, generateImageName: renditionName,
        formatOptions: { format: 'webp', options: { quality: 82 } } },
      { name: 'thumbnail', ...mediaResize, width: 560, height: 560, generateImageName: renditionName,
        formatOptions: { format: 'webp', options: { quality: 76 } } },
    ],
    adminThumbnail: 'thumbnail',
  },
  fields: [{ name: 'alt', label: 'Alternative text', type: 'text', required: true, maxLength: 250,
    admin: { description: 'Describe the image. The CMS generates WebP renditions for articles and cards. You can adjust the crop before saving.' } },
  { name: 'chatgptSha256', type: 'text', unique: true, admin: { hidden: true },
    access: { read: ({ req }) => managesNews(req.user) || req.user?.role === 'chatgpt-import',
      create: ({ req }) => req.context.chatgptImport === true, update: () => false } }],
  hooks: {
    beforeChange: [({ data, operation, req }) => {
      if (operation === 'update' && req.file) data.chatgptSha256 = null
      return data
    }],
  },
}

const publishedProfile: Where = { published: { equals: true } }

export const Profiles: CollectionConfig = {
  slug: 'profiles',
  labels: { singular: 'Public Profile', plural: 'Public Profiles' },
  admin: { group: 'Portal Settings', useAsTitle: 'name', defaultColumns: ['name', 'slug', 'published'],
    preview: doc => doc.published && doc.slug ? `/profile/${doc.slug}` : null },
  access: {
    read: ({ req }) => {
      if (req.user?.role === 'admin') return true
      const profile = req.user?.profile
      return profile ? { or: [publishedProfile, { id: { equals: typeof profile === 'object' ? profile.id : profile } }] } : publishedProfile
    },
    create: adminOnly,
    update: ({ req }) => {
      if (req.user?.role === 'admin') return true
      const profile = req.user?.profile
      return profile ? { id: { equals: typeof profile === 'object' ? profile.id : profile } } : false
    },
    delete: adminOnly,
  },
  fields: [
    { name: 'name', label: 'Public name', type: 'text', required: true, maxLength: 100 },
    { name: 'slug', label: 'Profile URL slug', type: 'text', required: true, unique: true, maxLength: 100,
      validate: validateSlug, admin: { description: 'For example, alex-morgan creates /profile/alex-morgan. The slug stays fixed to preserve existing links.' } },
    { name: 'photo', label: 'Profile photo', type: 'upload', relationTo: 'media' },
    { name: 'bio', label: 'Short bio', type: 'textarea', maxLength: 800 },
    { name: 'whatsapp', label: 'WhatsApp number', type: 'text', maxLength: 40,
      access: { read: ({ req, doc }) => Boolean(doc?.whatsappPublic || req.user?.role === 'admin' ||
        (req.user && doc?.id != null && profileID(req.user.profile) === doc.id)) },
      validate: (value?: string | null) => !value || Boolean(whatsappNumber(value)) || 'Enter a valid WhatsApp number.' },
    { name: 'whatsappPublic', label: 'Show WhatsApp on the public profile', type: 'checkbox', defaultValue: false },
    ...profileLinks.map(([name, label]) => ({
      name, label, type: 'text' as const, maxLength: 500,
      validate: (value?: string | null) => !value || Boolean(profileLink(value)) || 'Enter a valid HTTPS URL.',
    })),
    { name: 'published', label: 'Publish profile', type: 'checkbox', defaultValue: false,
      access: { create: ({ req }) => req.user?.role === 'admin', update: ({ req }) => req.user?.role === 'admin' } },
  ],
  hooks: {
    beforeValidate: [({ data, operation }) => operation === 'create' && data ? { ...data, slug: data.slug || slugify(data.name ?? '') } : data],
    beforeChange: [({ data, originalDoc, operation }) => {
      if (operation === 'update' && data.slug !== undefined && data.slug !== originalDoc?.slug) {
        throw new APIError('The profile slug is fixed to keep existing links working.', 400)
      }
      return data
    }],
  },
}

export const ContactMessages: CollectionConfig = {
  slug: 'contact-messages',
  labels: { singular: 'Contact Message', plural: 'Contact Messages' },
  admin: { group: 'Portal Settings', useAsTitle: 'name', defaultColumns: ['name', 'email', 'read', 'createdAt'] },
  access: { read: editorial, create: adminOnly, update: editorial, delete: adminOnly },
  fields: [
    { name: 'name', label: 'Sender name', type: 'text', required: true, maxLength: 199 },
    { name: 'email', label: 'Sender email', type: 'email', required: true },
    { name: 'message', label: 'Message', type: 'textarea', required: true, maxLength: 4970 },
    { name: 'read', label: 'Read', type: 'checkbox', defaultValue: false },
  ],
}

export const adPositions = [
  ['home-top', 'Homepage · Below header'],
  ['home-list', 'Homepage · Between latest articles'],
  ['home-list-lower', 'Homepage · Between lower articles'],
  ['sidebar-top', 'Sidebar · Top'],
  ['sidebar', 'Sidebar · Below Opinion'],
  ['article-inline', 'Article · Between paragraphs'],
  ['article-inline-middle', 'Long article · Middle'],
  ['article-inline-lower', 'Long article · Bottom'],
  ['article-bottom', 'Article · Below body'],
] as const
export type AdPosition = typeof adPositions[number][0]

export const Ads: CollectionConfig = {
  slug: 'ads',
  labels: { singular: 'Ad', plural: 'Ads' },
  admin: { group: 'Portal Settings', useAsTitle: 'name', defaultColumns: ['name', 'position', 'format', 'enabled', 'order'] },
  access: { read: ({ req }) => req.user?.role === 'admin', create: adminOnly, update: adminOnly, delete: adminOnly },
  fields: [
    { name: 'name', label: 'Campaign name', type: 'text', required: true, maxLength: 120 },
    { name: 'position', label: 'Placement', type: 'select', required: true, options: adPositions.map(([value, label]) => ({ value, label })) },
    { name: 'enabled', label: 'Enabled', type: 'checkbox', defaultValue: false },
    { name: 'startsAt', label: 'Starts', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { name: 'endsAt', label: 'Ends', type: 'date', admin: { date: { pickerAppearance: 'dayAndTime' } } },
    { ...order, admin: { description: 'For multiple active ads in one placement, the lowest order appears first.' } },
    { name: 'format', label: 'Format', type: 'select', required: true, defaultValue: 'banner', options: [
      { value: 'banner', label: 'Image banner' }, { value: 'adsense', label: 'Google AdSense' },
      { value: 'custom', label: 'Custom Script (MGID)' },
    ] },
    { name: 'banner', label: 'Banner image', type: 'upload', relationTo: 'media', admin: { condition: data => data.format === 'banner' } },
    { name: 'destination', label: 'Banner URL', type: 'text', validate: optionalURL, admin: { condition: data => data.format === 'banner' } },
    { name: 'publisherId', label: 'AdSense publisher ID', type: 'text', admin: { condition: data => data.format === 'adsense' }, validate: (v?: string | null) => !v || /^ca-pub-\d{16}$/.test(v) || 'Use ca-pub- followed by 16 digits.' },
    { name: 'slotId', label: 'AdSense slot ID', type: 'text', admin: { condition: data => data.format === 'adsense' }, validate: (v?: string | null) => !v || /^\d{1,20}$/.test(v) || 'Enter a numeric slot ID.' },
    { name: 'customCode', label: 'MGID widget code', type: 'textarea', maxLength: 12000,
      admin: { condition: data => data.format === 'custom',
        description: 'Paste the Simple JS snippet from MGID → Widgets → Get code. Include the widget and your site script.' } },
  ],
  hooks: { beforeChange: [({ data, originalDoc }) => {
    const ad = { ...originalDoc, ...data }
    if (ad.startsAt && ad.endsAt && new Date(ad.endsAt) <= new Date(ad.startsAt)) throw new APIError('The end time must follow the start time.', 400)
    if (ad.format === 'custom') {
      if ((ad.enabled || ad.customCode?.trim()) && !mgidWidgetFromCode(ad.customCode)) {
        throw new APIError('Paste Simple JS code for a single MGID widget with a valid data-widget-id.', 400)
      }
    } else if (ad.enabled && (ad.format === 'banner' ? !ad.banner : !ad.publisherId || !ad.slotId)) {
      throw new APIError('Complete the ad creative before enabling it.', 400)
    }
    return data
  }] },
}

export const PortalSettings: GlobalConfig = {
  slug: 'portal-settings',
  label: 'Site Settings',
  admin: { group: 'Portal Settings' },
  access: { read: publicRead, update: adminOnly },
  fields: [{ type: 'tabs', tabs: [
    { label: 'Branding and Footer', fields: [
      { name: 'siteName', label: 'Site name', type: 'text', required: true, defaultValue: 'ARKUS News CMS', maxLength: 80 },
      { name: 'logo', label: 'Logo', type: 'upload', relationTo: 'media' },
      { name: 'footerDescription', label: 'About this publication', type: 'textarea' },
      { name: 'footerLinks', label: 'Additional footer links', type: 'array', maxRows: 15, fields: [
        { name: 'label', label: 'Link label', type: 'text', required: true },
        { name: 'url', label: 'URL', type: 'text', required: true, validate: optionalURL },
      ] },
      { name: 'showNewsletter', label: 'Show the newsletter form', type: 'checkbox', defaultValue: true },
    ] },
    { label: 'Appearance', fields: [
      { name: 'featureCategory', label: 'Homepage feature category slug', type: 'text', defaultValue: 'technology', validate: validateSlug },
      { name: 'showHomeFeature', label: 'Show the featured category on the homepage', type: 'checkbox', defaultValue: true },
      { name: 'showMarketTicker', label: 'Show the market ticker below the navigation', type: 'checkbox', defaultValue: false },
      { name: 'latestCount', label: 'Number of latest articles on the homepage', type: 'number', min: 4, max: 48, defaultValue: 18,
        validate: (v?: number | null) => v == null || (Number.isInteger(v) && v >= 4 && v <= 48) || 'Enter a whole number between 4 and 48.' },
      ...[
        ['homeSidebar', 'Homepage sidebar'], ['articleSidebar', 'Article sidebar'],
        ['channelSidebar', 'Category and search sidebar'], ['pageSidebar', 'Page sidebar'],
        ['articleShare', 'Article sharing buttons'],
      ].map(([name, label]): Field => ({ name, label, type: 'checkbox', defaultValue: true })),
    ] },
    { label: 'SEO and Advertising', fields: [
      seoField(),
      { name: 'adsEnabled', label: 'Show active ads', type: 'checkbox', defaultValue: false },
      { name: 'mgidEnabled', label: 'Show MGID in the sidebar', type: 'checkbox', defaultValue: false },
      { name: 'adsenseEnabled', label: 'Load the Google AdSense script', type: 'checkbox', defaultValue: false,
        admin: { description: 'Loads one script on public pages. Manage Auto ads in your Google AdSense account.' } },
      { name: 'adsensePublisher', label: 'Google AdSense publisher ID', type: 'text',
        validate: (v?: string | null) => !v || /^ca-pub-\d{16}$/.test(v) || 'Use ca-pub- followed by 16 digits.' },
    ] },
    { label: 'AI Providers', fields: [
      { name: 'aiProviderForm', type: 'ui', admin: {
        components: { Field: '/components/AIProvidersField#AIProvidersField' },
      } },
    ] },
  ] }],
}
