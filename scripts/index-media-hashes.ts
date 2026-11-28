import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import path from 'node:path'
import { sql } from '@payloadcms/db-sqlite'
import { getPayload } from 'payload'
import config from '../src/payload.config'

const apply = process.argv.includes('--apply')
const mediaDir = path.resolve(process.env.ARKUS_MEDIA_DIR || 'data/media')
const payload = await getPayload({ config })
const db = payload.db.drizzle

try {
  const hashes = new Set((await db.run(sql`SELECT chatgpt_sha256 FROM media WHERE chatgpt_sha256 IS NOT NULL`))
    .rows.map(row => String(row.chatgpt_sha256)))
  const counts = { indexed: 0, duplicates: 0, missing: 0 }
  let lastId = 0
  for (;;) {
    const { rows } = await db.run(sql`SELECT id, filename FROM media WHERE id > ${lastId}
      AND chatgpt_sha256 IS NULL AND filename IS NOT NULL ORDER BY id LIMIT 100`)
    if (!rows.length) break
    for (const row of rows) {
      lastId = Number(row.id)
      const filename = String(row.filename)
      if (path.basename(filename) !== filename || filename === '.' || filename === '..' || /[\\/]/.test(filename)) {
        counts.missing++
        continue
      }
      const hash = createHash('sha256')
      try {
        for await (const chunk of createReadStream(path.join(mediaDir, filename))) hash.update(chunk)
      } catch (error) {
        if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error
        counts.missing++
        continue
      }
      const digest = hash.digest('hex')
      if (hashes.has(digest)) {
        counts.duplicates++
        continue
      }
      if (apply) {
        await db.run(sql`UPDATE OR IGNORE media SET chatgpt_sha256 = ${digest}
          WHERE id = ${lastId} AND filename = ${filename} AND chatgpt_sha256 IS NULL`)
      }
      hashes.add(digest)
      counts.indexed++
    }
  }
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'preview', ...counts }))
} finally {
  await payload.destroy()
}
