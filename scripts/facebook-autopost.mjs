import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const preview = process.argv.includes('--preview')
const enabled = process.env.FACEBOOK_AUTOPUBLISH === 'true'
if (!preview && !enabled) process.exit(0)

const pageId = process.env.FACEBOOK_PAGE_ID ?? ''
const token = process.env.FACEBOOK_PAGE_ACCESS_TOKEN
const apiVersion = process.env.FACEBOOK_GRAPH_VERSION ?? 'v27.0'
const startsAt = process.env.FACEBOOK_AUTOPUBLISH_FROM ?? ''
const origin = process.env.ARKUS_ORIGIN
if (!preview && (!token || !/^\d+$/.test(pageId) || !/^v\d+\.\d+$/.test(apiVersion) ||
    !Number.isFinite(Date.parse(startsAt)) || !/^https:\/\//.test(origin ?? ''))) {
  throw new Error('Lengkapi ID halaman, Page Access Token, waktu aktivasi dan origin HTTPS publik.')
}

const uri = process.env.DATABASE_URI || 'file:./data/arkus.db'
if (!uri.startsWith('file:') || uri.startsWith('file://') && !uri.startsWith('file:///')) {
  throw new Error('Auto-post Facebook memerlukan database SQLite lokal.')
}
const filename = uri.startsWith('file://') ? fileURLToPath(uri) : uri.slice(5)
const db = new DatabaseSync(filename, { readOnly: preview, timeout: 5000 })
const due = `
  SELECT posts.id, posts.slug, posts.title, posts.summary
  FROM facebook_outbox AS queue JOIN posts ON posts.id = queue.post_id
  WHERE queue.state = 'pending' AND posts._status = 'published' AND posts.legacy_id IS NULL
    AND (posts.published_at IS NULL OR julianday(posts.published_at) <= julianday('now'))
`

try {
  if (preview) {
    const pending = db.prepare(`${due} ORDER BY queue.queued_at, posts.id LIMIT 10`).all()
    const states = db.prepare('SELECT state, COUNT(*) AS total FROM facebook_outbox GROUP BY state ORDER BY state').all()
    console.log(JSON.stringify({ states, pending }, null, 2))
  } else {
    const endpoint = `https://graph.facebook.com/${apiVersion}/${pageId}/feed`
    const cutoff = new Date(startsAt).toISOString()
    const candidates = db.prepare(`${due}
      AND MAX(julianday(queue.queued_at), COALESCE(julianday(posts.published_at), 0)) >= julianday(?)
      ORDER BY queue.queued_at, posts.id LIMIT 10`).all(cutoff)
    const claim = db.prepare(`
      UPDATE facebook_outbox SET state = 'sending', attempted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE state = 'pending' AND post_id IN (SELECT id FROM (${due} AND posts.id = ?))
    `)
    const finish = db.prepare('UPDATE facebook_outbox SET state = ?, facebook_id = ?, detail = ? WHERE post_id = ?')

    for (const post of candidates) {
      const link = new URL('/' + encodeURIComponent(post.slug), origin).href
      if (!claim.run(post.id).changes) continue
      let state = 'unknown'
      let facebookId = null
      let detail = 'The request outcome is uncertain. Check the Facebook Page before retrying.'
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(15000),
          body: new URLSearchParams({ link, message: [post.title, post.summary].filter(Boolean).join('\n\n') }),
        })
        const result = await response.json().catch(() => null)
        if (response.ok && typeof result?.id === 'string' && /^\d+(?:_\d+)?$/.test(result.id)) {
          state = 'sent'
          facebookId = result.id
          detail = null
        } else if (response.status >= 400 && response.status < 500 && Number.isInteger(result?.error?.code)) {
          state = 'failed'
          detail = `Graph API HTTP ${response.status}, kode ${result.error.code}`
        }
      } catch {
        // An interrupted request may already have created a Page post.
      }
      finish.run(state, facebookId, detail, post.id)
      console.log(`Facebook auto-post article ${post.id}: ${state}`)
      if (state !== 'sent') break
    }
  }
} finally {
  db.close()
}
