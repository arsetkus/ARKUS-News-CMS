import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { sql } from '@payloadcms/db-sqlite'
import { APIError, type Payload } from 'payload'
import type { AIProviderInput } from '@/ai-settings'

type StoredProvider = Omit<AIProviderInput, 'clearKey'>
export type RuntimeProvider = StoredProvider

function encryptionKey() {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('Missing Payload secret')
  return createHash('sha256').update('arkus:ai-provider-key:v1\0').update(secret).digest()
}

function binding({ id, format, endpoint }: StoredProvider) {
  return Buffer.from(JSON.stringify([id, format, endpoint]))
}

function seal(provider: StoredProvider) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce)
  cipher.setAAD(binding(provider))
  const buffer = Buffer.concat([cipher.update(provider.apiKey, 'utf8'), cipher.final()])
  return [nonce, cipher.getAuthTag(), buffer].map(part => part.toString('base64url')).join('.')
}

function unseal(provider: StoredProvider) {
  if (!provider.apiKey) return ''
  const [nonce, tag, encrypted] = provider.apiKey.split('.').map(part => Buffer.from(part, 'base64url'))
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), nonce)
  cipher.setAAD(binding(provider))
  cipher.setAuthTag(tag)
  return Buffer.concat([cipher.update(encrypted), cipher.final()]).toString('utf8')
}

async function read(payload: Payload) {
  const { rows: [row] } = await payload.db.drizzle.run(sql`SELECT revision, providers FROM arkus_ai_settings WHERE id = 1`)
  return { revision: Number(row?.revision ?? 0), providers: row ? JSON.parse(String(row.providers)) as StoredProvider[] : [] }
}

export async function publicAISettings(payload: Payload) {
  const { revision, providers } = await read(payload)
  return { revision, providers: providers.map(({ apiKey, ...provider }) => ({ ...provider, hasKey: Boolean(apiKey) })) }
}

export async function saveAISettings(payload: Payload, revision: number, providers: AIProviderInput[]) {
  const previous = await read(payload)
  if (previous.revision !== revision) throw new APIError('AI settings changed. Reload before saving.', 409)
  const existing = new Map(previous.providers.map(provider => [provider.id, provider]))
  const stored = providers.map(({ clearKey, ...provider }) => {
    if (provider.apiKey) return { ...provider, apiKey: seal(provider) }
    const old = existing.get(provider.id)
    if (clearKey || !old?.apiKey) return provider
    if (old.endpoint !== provider.endpoint || old.format !== provider.format) {
      throw new APIError('Enter or clear the saved API key when changing the endpoint or API format.', 400)
    }
    return { ...provider, apiKey: old.apiKey }
  })
  const next = revision + 1
  const { rowsAffected } = await payload.db.drizzle.run(sql`
    INSERT INTO arkus_ai_settings (id, revision, providers) VALUES (1, ${next}, ${JSON.stringify(stored)})
    ON CONFLICT(id) DO UPDATE SET revision = excluded.revision, providers = excluded.providers
    WHERE arkus_ai_settings.revision = ${revision}
  `)
  if (rowsAffected !== 1) throw new APIError('AI settings changed. Reload before saving.', 409)
  return { revision: next, providers: stored.map(({ apiKey, ...provider }) => ({ ...provider, hasKey: Boolean(apiKey) })) }
}

export async function configuredAIProviders(payload: Payload) {
  const { revision, providers } = await read(payload)
  if (revision) return providers.filter(provider => provider.enabled).flatMap(provider => {
    try { return [{ ...provider, apiKey: unseal(provider) }] } catch {
      payload.logger.warn({ provider: provider.name }, 'Could not decrypt AI provider credential')
      return []
    }
  })

  // Existing environment installations remain usable until the dashboard settings are saved.
  return ([
    { name: 'DeepSeek', format: 'chat', apiKey: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL || 'deepseek-flash',
      endpoint: `${(process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '')}/chat/completions` },
    { name: 'OpenAI', format: 'responses', apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      endpoint: `${(process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '')}/responses` },
  ] as const).flatMap(({ apiKey, ...provider }) => apiKey?.trim() ? [{
    ...provider, apiKey: apiKey.trim(), id: provider.name, enabled: true, jsonMode: true, tokenField: 'max_tokens' as const,
  }] : [])
}
