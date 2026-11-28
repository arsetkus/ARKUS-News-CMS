import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const callback = 'https://chatgpt.com/connector_platform_oauth_redirect'
export const importScope = 'arkus:drafts:import'
const opaque = /^[A-Za-z0-9_-]{43}$/
const hash = (value: string) => createHash('sha256').update(value).digest('base64url')
const now = () => Math.floor(Date.now() / 1000)

export function sameSecret(left: string, right: string) {
  return timingSafeEqual(Buffer.from(hash(left)), Buffer.from(hash(right)))
}

export function connectorSettings() {
  const url = URL.parse(process.env.CHATGPT_MCP_ORIGIN ?? process.env.ARKUS_ORIGIN ?? '')
  const clientId = process.env.CHATGPT_MCP_CLIENT_ID
  const clientSecret = process.env.CHATGPT_MCP_CLIENT_SECRET
  const redirect = process.env.CHATGPT_MCP_REDIRECT_URI || callback
  const local = Boolean(process.env.CHATGPT_MCP_ORIGIN && url?.protocol === 'http:' && url.hostname === '127.0.0.1')
  if (!url || (url.protocol !== 'https:' && !local) ||
    !clientId || !clientSecret || clientSecret.length < 32 ||
    (redirect !== callback && !/^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]+$/.test(redirect))) return null
  return { origin: url.origin, resource: `${url.origin}/api/chatgpt-mcp`, clientId, clientSecret, redirect }
}

export type ConnectorSettings = NonNullable<ReturnType<typeof connectorSettings>>

export function resourceMetadata(settings: ConnectorSettings) {
  return { resource: settings.resource, authorization_servers: [settings.origin], scopes_supported: [importScope], bearer_methods_supported: ['header'] }
}

export function authorizationMetadata(settings: ConnectorSettings) {
  return {
    issuer: settings.origin,
    authorization_endpoint: `${settings.resource}/oauth/authorize`,
    token_endpoint: `${settings.resource}/oauth/token`,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'],
    token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    code_challenge_methods_supported: ['S256'], scopes_supported: [importScope], authorization_response_iss_parameter_supported: true,
  }
}

const flowSchema = z.object({ state: z.string().min(1).max(1024), challenge: z.string().regex(opaque) })
type Flow = z.infer<typeof flowSchema>

export function authorizationFlow(values: URLSearchParams, settings: ConnectorSettings): Flow | null {
  if (values.get('client_id') !== settings.clientId || values.get('redirect_uri') !== settings.redirect ||
    values.get('response_type') !== 'code' || values.get('code_challenge_method') !== 'S256' ||
    (values.has('scope') && values.get('scope') !== importScope) ||
    (values.has('resource') && values.get('resource') !== settings.resource)) return null
  const result = flowSchema.safeParse({ state: values.get('state'), challenge: values.get('code_challenge') })
  return result.data ?? null
}

const consentSchema = flowSchema.extend({ userId: z.number().int().positive(), expires: z.number(), resource: z.string() })

function consentSignature(value: string) {
  if (!process.env.PAYLOAD_SECRET) throw new Error('Missing Payload secret')
  return createHmac('sha256', process.env.PAYLOAD_SECRET).update('chatgpt-consent:').update(value).digest('base64url')
}

export function consentToken(flow: Flow, userId: number, settings: ConnectorSettings) {
  const body = Buffer.from(JSON.stringify({ ...flow, userId, expires: now() + 300, resource: settings.resource })).toString('base64url')
  return `${body}.${consentSignature(body)}`
}

export function consentFlow(token: string, userId: number, settings: ConnectorSettings): Flow | null {
  const [body, signature, extra] = token.split('.')
  if (!body || !signature || extra !== undefined || token.length > 4096 || !sameSecret(signature, consentSignature(body))) return null
  try {
    const flow = consentSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf8')))
    return flow.userId === userId && flow.expires > now() && flow.resource === settings.resource ? flow : null
  } catch { return null }
}

function storage<T>(operation: (db: DatabaseSync) => T): T {
  const filename = path.resolve('data', 'chatgpt-mcp.sqlite')
  mkdirSync(path.dirname(filename), { recursive: true })
  const db = new DatabaseSync(filename)
  try {
    db.exec(`PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS grants (
        digest TEXT PRIMARY KEY, kind TEXT NOT NULL, editor INTEGER NOT NULL, expires INTEGER NOT NULL,
        resource TEXT NOT NULL, client TEXT NOT NULL, challenge TEXT
      );
      CREATE INDEX IF NOT EXISTS grants_expiry ON grants(expires);`)
    return operation(db)
  } finally { db.close() }
}

function issue(db: DatabaseSync, kind: 'code' | 'access' | 'refresh', editor: number, ttl: number, settings: ConnectorSettings, challenge?: string) {
  const value = randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO grants VALUES (?, ?, ?, ?, ?, ?, ?)').run(hash(value), kind, editor, now() + ttl,
    settings.resource, settings.clientId, challenge ?? null)
  return value
}

export function grantCode(flow: Flow, editor: number, settings: ConnectorSettings) {
  const code = storage(db => issue(db, 'code', editor, 90, settings, flow.challenge))
  const redirect = new URL(settings.redirect)
  redirect.search = new URLSearchParams({ code, state: flow.state, iss: settings.origin }).toString()
  return redirect
}

export function clientAuthenticated(headers: Headers, form: URLSearchParams, settings: ConnectorSettings) {
  const basic = headers.get('authorization')
  let client = form.get('client_id') ?? ''
  let secret = form.get('client_secret') ?? ''
  if (basic) {
    if (!basic.startsWith('Basic ') || basic.length > 1024 || form.has('client_secret')) return false
    const values = Buffer.from(basic.slice(6), 'base64').toString('utf8')
    const separator = values.indexOf(':')
    if (separator < 0) return false
    try {
      const basicClient = decodeURIComponent(values.slice(0, separator))
      if (client && client !== basicClient) return false
      client = basicClient
      secret = decodeURIComponent(values.slice(separator + 1))
    } catch { return false }
  }
  return client === settings.clientId && sameSecret(secret, settings.clientSecret)
}

export function exchangeGrant(form: URLSearchParams, settings: ConnectorSettings) {
  const type = form.get('grant_type')
  const refresh = type === 'refresh_token'
  const grant = form.get(refresh ? 'refresh_token' : 'code') ?? ''
  const verifier = form.get('code_verifier') ?? ''
  if (!opaque.test(grant) || (form.has('resource') && form.get('resource') !== settings.resource) ||
    (form.has('scope') && form.get('scope') !== importScope) ||
    (!refresh && (type !== 'authorization_code' || form.get('redirect_uri') !== settings.redirect || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)))) return null
  return storage(db => {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.prepare('DELETE FROM grants WHERE expires <= ?').run(now())
      const row = db.prepare(`DELETE FROM grants WHERE digest = ? AND kind = ? AND resource = ? AND client = ?
        AND (? = 1 OR challenge = ?) RETURNING editor`).get(hash(grant), refresh ? 'refresh' : 'code', settings.resource,
        settings.clientId, refresh ? 1 : 0, hash(verifier))
      const expires = 3600
      const result = row ? { token_type: 'Bearer', expires_in: expires, scope: importScope,
        access_token: issue(db, 'access', Number(row.editor), expires, settings),
        refresh_token: issue(db, 'refresh', Number(row.editor), 30 * 86400, settings) } : null
      db.exec('COMMIT')
      return result
    } catch (error) { db.exec('ROLLBACK'); throw error }
  })
}

export function tokenEditor(headers: Headers, settings: ConnectorSettings) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(headers.get('authorization') ?? '')?.[1]
  if (!token) return null
  return storage(db => {
    const row = db.prepare(`SELECT editor FROM grants WHERE digest = ? AND kind = 'access' AND expires > ?
      AND resource = ? AND client = ?`).get(hash(token), now(), settings.resource, settings.clientId)
    return row ? Number(row.editor) : null
  })
}
