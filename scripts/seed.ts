import { randomBytes } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { getPayload } from 'payload'
import { richArticleValue } from '../src/article-rich-text'
import { editorialPageSlug, termsPageSlug } from '../src/page-path'
import config from '../src/payload.config'
import type { Post } from '../src/payload-types'

type DemoArticle = Pick<Post, 'title' | 'slug' | 'summary' | 'body' | 'category' | 'dateline' | 'relatedKeywords'> & {
  photo: string
  alt: string
  caption: string
  videoURL?: string
}

const demo = process.argv.includes('--demo')
const demoAdmin = process.argv.includes('--demo-admin')
const origin = process.env.ARKUS_ORIGIN || 'http://127.0.0.1:34128'
if (demoAdmin) {
  const url = URL.parse(origin)
  if (!demo || !url || !['http:', 'https:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('Use --demo-admin with --demo and a local ARKUS_ORIGIN.')
  }
}

const payload = await getPayload({ config })
try {
  const pages = [
    { slug: editorialPageSlug, title: 'Contact', body: '<p>Use the form below to send the newsroom a news tip, question, or correction.</p>' },
    { slug: termsPageSlug, title: 'Terms & Conditions', body: '<p>This installation includes a sample terms page. The publisher can replace this text with the terms and privacy information for their publication.</p>' },
  ] as const

  for (const page of pages) {
    const existing = await payload.count({ collection: 'pages', overrideAccess: true, where: { slug: { equals: page.slug } } })
    if (!existing.totalDocs) {
      await payload.create({
        collection: 'pages', overrideAccess: true,
        data: { ...page, body: richArticleValue(page.body), showInFooter: true, _status: 'published' },
      })
    }
  }

  if (demo) {
    const samples = JSON.parse(await readFile('demo/articles.json', 'utf8')) as DemoArticle[]
    const now = Date.now()
    let count = 0
    let videosAdded = 0
    for (const [index, { photo, alt, caption, ...article }] of samples.entries()) {
      const { docs: [existing] } = await payload.find({
        collection: 'posts', overrideAccess: true, depth: 0, limit: 1,
        where: { slug: { equals: article.slug } },
        select: { byline: true, videoURL: true, _status: true },
      })
      if (existing) {
        if (existing._status === 'published' && existing.byline === 'Demo Newsroom' &&
            !existing.videoURL && article.videoURL) {
          await payload.update({ collection: 'posts', id: existing.id, overrideAccess: true, data: { videoURL: article.videoURL } })
          videosAdded++
        }
        continue
      }
      const previous = await payload.find({ collection: 'media', overrideAccess: true, limit: 1,
        where: { filename: { equals: photo } } })
      const cover = previous.docs[0] ?? await payload.create({
        collection: 'media', overrideAccess: true, filePath: 'demo/images/' + photo, data: { alt },
      })
      await payload.create({
        collection: 'posts', overrideAccess: true,
        data: {
          ...article, cover: cover.id, coverCaption: caption, byline: 'Demo Newsroom',
          showInTopStory: index === 0, _status: 'published',
          publishedAt: new Date(now - (index + 1) * 60 * 60_000).toISOString(),
        },
      })
      count++
    }
    console.log(`Added ${count} sample articles.`)
    if (videosAdded) console.log(`Added video to ${videosAdded} existing demo articles.`)
  }

  if (demoAdmin) {
    const email = 'admin@arkus.test'
    const credentialsPath = 'data/demo-admin-credentials.txt'
    const users = await payload.count({ collection: 'users', overrideAccess: true })
    if (users.totalDocs === 0) {
      const password = randomBytes(24).toString('base64url')
      const credentials = `URL: ${new URL('/admin', origin).href}\nEmail: ${email}\nPassword: ${password}\n`
      await payload.create({
        collection: 'users', overrideAccess: true,
        data: { email, password, name: 'Demo Administrator', role: 'admin' },
      })
      try {
        await writeFile(credentialsPath, credentials, { mode: 0o600 })
        console.log(`Test administrator created. Credentials are in ${credentialsPath}.`)
      } catch (error) {
        console.error(`Could not write ${credentialsPath}: ${error instanceof Error ? error.message : String(error)}`)
        console.log(credentials)
      }
    } else {
      console.log('This database already has user accounts. Use an existing administrator to sign in.')
    }
  }
} finally {
  await payload.destroy()
}
