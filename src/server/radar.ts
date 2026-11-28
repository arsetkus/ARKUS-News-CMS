import { newsroomTimeZone } from '@/server/newsroom-time'
import { randomUUID, verify } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const publicKeyPath = () => process.env.ARKUS_RADAR_PUBLIC_KEY_FILE || resolve('data/radar-bridge-public.pem')
const databasePath = () => process.env.ARKUS_RADAR_DB || resolve('data/radar-newsroom.sqlite')
const formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: newsroomTimeZone, dateStyle: 'short', timeStyle: 'short' })

export const radarSourceURL = z.url({ protocol: /^https?$/ }).max(1500).refine(value => {
  if (!URL.canParse(value)) return false
  const url = new URL(value)
  return !url.username && !url.password
})
const sourceSchema = z.object({
  title: z.string().trim().min(1).max(300), url: radarSourceURL,
  excerpt: z.string().trim().max(600).optional(), publisher: z.string().trim().max(100).optional(),
})
const itemSchema = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  title: z.string().trim().min(1).max(300),
  score: z.number().min(0).max(100),
  region: z.enum(['regional', 'national']),
  sources: z.array(sourceSchema).min(1).max(5),
})
export const radarRequest = z.discriminatedUnion('action', [
  z.object({ action: z.literal('poll') }),
  z.object({ action: z.literal('draft') }),
  z.object({ action: z.literal('finish'), id: z.string().max(40), lease: z.uuid(), items: z.array(itemSchema).max(40) }),
  z.object({ action: z.literal('fail'), id: z.string().max(40), lease: z.uuid() }),
])

export type RadarItem = z.infer<typeof itemSchema>
type Job = { id: string; kind: 'morning' | 'scan' | 'social'; status: 'queued' | 'running' | 'complete' | 'failed'; created: number; done: number | null; items: string | null }

export function radarStorage<T>(action: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(/* turbopackIgnore: true */ databasePath())
  try {
    db.exec(`
      PRAGMA busy_timeout = 4000;
      CREATE TABLE IF NOT EXISTS radar_jobs (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, lease TEXT, lease_until INTEGER, done INTEGER, items TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS radar_one_scan ON radar_jobs(kind)
        WHERE kind = 'scan' AND status IN ('queued', 'running');
      CREATE TABLE IF NOT EXISTS radar_requests (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS radar_drafts (
        batch TEXT NOT NULL, topic INTEGER NOT NULL, item TEXT NOT NULL, social TEXT,
        status TEXT NOT NULL DEFAULT 'queued', lease TEXT, lease_until INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0, next_try INTEGER NOT NULL DEFAULT 0,
        article TEXT, note TEXT, PRIMARY KEY (batch, topic)
      );
      CREATE INDEX IF NOT EXISTS radar_drafts_work ON radar_drafts(status, next_try);
    `)
    return action(db)
  } finally {
    db.close()
  }
}

export function radarConnected() {
  try { return readFileSync(/* turbopackIgnore: true */ publicKeyPath(), 'utf8').includes('BEGIN PUBLIC KEY') } catch { return false }
}

export function authorizeRadar(request: Request, body: Buffer, now = Date.now()) {
  const timestamp = request.headers.get('x-radar-time') ?? ''
  const nonce = request.headers.get('x-radar-nonce') ?? ''
  const signature = request.headers.get('x-radar-signature') ?? ''
  if (!/^\d{13}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 120_000 ||
    !/^[a-f0-9]{32}$/.test(nonce) || !/^[a-zA-Z0-9+/]{86}==$/.test(signature)) return false
  try {
    if (!verify(null, Buffer.concat([Buffer.from(timestamp + '\n' + nonce + '\n'), body]),
      readFileSync(/* turbopackIgnore: true */ publicKeyPath()), Buffer.from(signature, 'base64'))) return false
  } catch { return false }
  return radarStorage(db => {
    db.prepare('DELETE FROM radar_requests WHERE expires < ?').run(now)
    return db.prepare('INSERT OR IGNORE INTO radar_requests VALUES (?, ?)').run(nonce, now + 240_000).changes === 1
  })
}

function expireJobs(db: DatabaseSync, now: number) {
  db.prepare("UPDATE radar_jobs SET status = 'failed', done = ? WHERE status = 'running' AND lease_until < ? AND attempts >= 3").run(now, now)
  db.prepare("UPDATE radar_jobs SET status = 'failed', done = ? WHERE kind = 'scan' AND status = 'queued' AND created < ?")
    .run(now, now - 30 * 60_000)
}

export function queueRadarScan(now = Date.now()) {
  return radarStorage(db => {
    expireJobs(db, now)
    db.prepare("INSERT OR IGNORE INTO radar_jobs (id, kind, status, created) VALUES (?, 'scan', 'queued', ?)").run(randomUUID(), now)
  })
}

export function nextRadarJob(now = Date.now()) {
  return radarStorage(db => {
    const [day, time] = formatter.format(new Date(now)).split(' ')
    if (time >= '08:00') {
      db.prepare("INSERT OR IGNORE INTO radar_jobs (id, kind, status, created) VALUES (?, 'morning', 'queued', ?)").run(day, now)
    }
    expireJobs(db, now)
    db.prepare("DELETE FROM radar_jobs WHERE created < ?").run(now - 30 * 86_400_000)
    db.prepare('DELETE FROM radar_drafts WHERE NOT EXISTS (SELECT 1 FROM radar_jobs WHERE id = radar_drafts.batch)').run()
    const lease = randomUUID()
    return db.prepare(`
      UPDATE radar_jobs SET status = 'running', attempts = attempts + 1, lease = ?, lease_until = ?
      WHERE id = (SELECT id FROM radar_jobs WHERE status IN ('queued', 'running') AND COALESCE(lease_until, 0) < ?
        ORDER BY kind = 'morning' DESC, created DESC LIMIT 1)
      AND NOT EXISTS (SELECT 1 FROM radar_jobs WHERE status = 'running' AND lease_until >= ?)
      RETURNING id, kind, lease
    `).get(lease, now + 10 * 60_000, now, now) ?? null
  })
}

export function finishRadarJob(input: Extract<z.infer<typeof radarRequest>, { action: 'finish' | 'fail' }>, now = Date.now()) {
  return radarStorage(db => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const job = db.prepare("SELECT kind, status, attempts FROM radar_jobs WHERE id = ? AND lease = ?").get(input.id, input.lease)
      if (!job) { db.exec('ROLLBACK'); return false }
      if (job.status !== 'running') { db.exec('COMMIT'); return true }
      if (input.action === 'fail' && Number(job.attempts) < 3) {
        db.prepare("UPDATE radar_jobs SET status = 'queued', lease_until = ? WHERE id = ?").run(now + 60_000, input.id)
        db.exec('COMMIT')
        return true
      }
      const distinct = input.action === 'finish'
        ? [...new Map(input.items.map(item => [item.id, item])).values()].sort((a, b) => b.score - a.score || a.id - b.id)
        : []
      const seen = new Set<number>()
      if (job.kind === 'scan') {
        const rows = db.prepare("SELECT items FROM radar_jobs WHERE kind IN ('morning', 'scan') AND status = 'complete' AND done >= ?").all(now - 7 * 86_400_000)
        for (const row of rows) for (const item of JSON.parse(String(row.items)) as RadarItem[]) seen.add(item.id)
      }
      const items = distinct.filter(item => !seen.has(item.id)).slice(0, job.kind === 'scan' ? 5 : 10)
      const prepare = db.prepare('INSERT OR IGNORE INTO radar_drafts (batch, topic, item) VALUES (?, ?, ?)')
      for (const item of items) prepare.run(input.id, item.id, JSON.stringify(item))
      db.prepare('UPDATE radar_jobs SET status = ?, done = ?, items = ? WHERE id = ?')
        .run(input.action === 'finish' ? 'complete' : 'failed', now, JSON.stringify(items), input.id)
      db.exec('COMMIT')
      return true
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  })
}

export function radarInbox() {
  return radarStorage(db => {
    expireJobs(db, Date.now())
    const results = db.prepare(`
      SELECT id, kind, status, created, done, items FROM radar_jobs
      ORDER BY created DESC LIMIT 30
    `).all() as Job[]
    return results.map(({ items, ...job }) => ({ ...job, items: items ? JSON.parse(items) as RadarItem[] : [] }))
  })
}
