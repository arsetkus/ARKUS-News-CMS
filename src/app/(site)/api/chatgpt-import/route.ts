import config from '@payload-config'
import { randomUUID } from 'node:crypto'
import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { APIError, getPayload } from 'payload'
import { managesNews } from '@/news'
import { importChatGPTArticle, readImportPackage, validImportToken } from '@/server/chatgpt-import'

const rateWindow = 60_000
const rateLimit = 12
const limitByActor = new Map<number, { since: number; count: number }>()

export async function POST(request: Request) {
  const requestId = randomUUID()
  const payload = await getPayload({ config })
  const authorization = request.headers.get('authorization')
  let actor: number | undefined
  let externalId: string | undefined
  let stage = 'authentication'

  async function audit(status: number, outcome: string) {
    const entry = { requestId, at: new Date().toISOString(), channel: authorization ? 'rest' : 'dashboard',
      actor, externalId, stage, status, outcome }
    if (!actor) {
      payload.logger.warn(entry, 'ChatGPT import rejected before authentication')
      return
    }
    try {
      const logPath = process.env.CHATGPT_IMPORT_LOG_PATH ?? path.resolve('data', 'chatgpt-import.ndjson')
      await appendFile(logPath, JSON.stringify(entry) + '\n', { mode: 0o600 })
    } catch {
      payload.logger.error(entry, 'Could not persist the ChatGPT import log')
    }
  }

  try {
    let user
    if (authorization !== null) {
      const id = Number(process.env.CHATGPT_IMPORT_USER_ID)
      if (!Number.isSafeInteger(id) || id <= 0 || !validImportToken(authorization)) {
        throw new APIError('Invalid import credentials.', 401)
      }
      // The token is accepted only by this endpoint. The account lookup binds it to a non-editor identity.
      user = await payload.findByID({ collection: 'users', id, depth: 0, disableErrors: true, overrideAccess: true,
        select: { id: true, name: true, role: true, email: true, publishNews: true } })
      if (user?.role !== 'chatgpt-import' || user.publishNews) throw new APIError('The import account is inactive.', 403)
    } else {
      const url = new URL(request.url)
      const expectedOrigin = process.env.ARKUS_ORIGIN ?? `${url.protocol}//${request.headers.get('host') ?? url.host}`
      if (request.headers.get('origin') !== expectedOrigin) throw new APIError('Invalid dashboard request origin.', 403)
      const session = await payload.auth({ headers: request.headers })
      if (!session.user) throw new APIError('Sign in to the dashboard first.', 401)
      if (!managesNews(session.user)) throw new APIError('Import is available to editors and administrators.', 403)
      user = session.user
    }

    actor = user.id
    stage = 'rate_limit'
    const now = Date.now()
    for (const [id, entry] of limitByActor) if (now - entry.since >= rateWindow) limitByActor.delete(id)
    const rate = limitByActor.get(actor) ?? { since: now, count: 0 }
    limitByActor.set(actor, rate)
    if (rate.count >= rateLimit) throw new APIError('Too many import requests. Try again in one minute.', 429)
    rate.count++
    stage = 'validation'
    const input = await readImportPackage(request)
    externalId = input.article.externalId
    stage = 'import'
    const result = await importChatGPTArticle(payload, user, input)
    const status = result.outcome === 'created' ? 201 : 200
    await audit(status, result.outcome)
    return Response.json({ ...result, requestId }, { status })
  } catch (error) {
    const status = error instanceof APIError && error.status >= 400 && error.status < 500 ? error.status : 503
    const publicMessage = error instanceof APIError && error.isPublic ? error.message : undefined
    await audit(status, 'failed')
    if (status === 503) payload.logger.error({ requestId, stage, errorType: error instanceof Error ? error.name : 'Unknown' }, 'ChatGPT import failed')
    return Response.json({ error: publicMessage ?? (status === 503 ? 'Import storage is temporarily unavailable. Retry the same package.' : 'Import rejected.'), requestId },
      { status, headers: status === 429 ? { 'Retry-After': '60' } : undefined })
  }
}
