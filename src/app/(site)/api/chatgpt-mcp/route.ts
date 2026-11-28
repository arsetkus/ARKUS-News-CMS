import config from '@payload-config'
import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { APIError, getPayload } from 'payload'
import { z } from 'zod'
import { articleSummaryLimit } from '@/article-summary'
import { managesNews } from '@/news'
import { importChatGPTArticle, readBoundedBody, validateImportPackage } from '@/server/chatgpt-import'
import { connectorSettings, importScope, tokenEditor } from '@/server/chatgpt-mcp-auth'

const securitySchemes = [{ type: 'oauth2', scopes: [importScope] }]
const fileSchema = {
  type: 'object', additionalProperties: false, required: ['download_url', 'file_id'],
  properties: { download_url: { type: 'string' }, file_id: { type: 'string' }, mime_type: { type: 'string' }, file_name: { type: 'string' } },
}
const tool = {
  name: 'import_chatgpt_draft', title: 'Send a draft to ARKUS',
  description: `Import a finished article and illustration as a ARKUS draft on user request. Prepare and validate the version 1 package before calling this tool. Maximum summary length: ${articleSummaryLimit} characters. Reuse externalId and slug when retrying.`,
  inputSchema: { type: 'object', additionalProperties: false, required: ['article', 'illustration'], properties: {
    article: { ...fileSchema, description: 'Version 1 article.json attachment, UTF-8, up to 512 KiB. Requires schemaVersion, externalId prefixed with chatgpt:, origin.platform chatgpt, title, slug, summary, body, category, tags, seo, sources, verification.checkedAt (ISO 8601 with timezone), and illustration.' },
    illustration: { ...fileSchema, description: 'The original illustration selected by the user, attached separately from the JSON. Static JPEG, PNG, WebP, GIF, or AVIF, up to 8 MiB and 20 megapixels.' },
  } },
  outputSchema: { type: 'object', additionalProperties: false, required: ['id', 'status', 'outcome', 'editorUrl'], properties: {
    id: { type: 'integer' }, status: { type: 'string', enum: ['draft'] },
    outcome: { type: 'string', enum: ['created', 'updated', 'unchanged'] }, editorUrl: { type: 'string' },
  } },
  securitySchemes, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  _meta: { securitySchemes, 'openai/fileParams': ['article', 'illustration'] },
}
const attachment = z.strictObject({ download_url: z.string().max(4096), file_id: z.string().min(1).max(255),
  mime_type: z.string().max(100).optional(), file_name: z.string().max(255).optional() })
const inputs = z.strictObject({ article: attachment, illustration: attachment })
const rpc = z.object({ jsonrpc: z.literal('2.0'), id: z.union([z.string().max(255), z.number()]).optional(),
  method: z.string().max(100), params: z.record(z.string(), z.unknown()).optional() })

function attachmentOrigin(url: URL | null) {
  return {
    scheme: url?.protocol === 'https:' ? 'https' : url?.protocol === 'http:' ? 'http' : url ? 'other' : 'invalid',
    host: url && /^[a-z0-9.-]{1,253}$/.test(url.hostname) ? url.hostname : undefined,
    customPort: Boolean(url?.port),
    credentials: Boolean(url?.username || url?.password),
  }
}

function isChatGPTFileUrl(url: URL | null): url is URL {
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return false
  // ChatGPT supplied these regional CDN hosts in production attachment requests.
  return url.hostname === 'files.oaiusercontent.com' ||
    url.hostname === 'sdmntprseasia.oaiusercontent.com' ||
    url.hostname === 'sdmntprcentralindia.oaiusercontent.com' ||
    url.hostname === 'sdmntprindiasocentral.oaiusercontent.com' ||
    url.hostname === 'sdmntpreastus3.oaiusercontent.com' ||
    url.hostname === 'oaisdmntprindiasocentral.blob.core.windows.net' ||
    url.hostname === 'oaisdmntprseasia.blob.core.windows.net'
}

async function download(url: URL, limit: number) {
  const response = await fetch(url, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(12_000) }).catch(() => null)
  if (!response?.ok) throw new APIError('Unable to download the ChatGPT file. Select it again to refresh the link.', 422)
  return readBoundedBody(response, limit)
}

export function GET() { return new Response(null, { status: connectorSettings() ? 405 : 404, headers: { Allow: 'POST' } }) }

const limits = new Map<number, number>()

export async function POST(request: Request) {
  const settings = connectorSettings()
  if (!settings) return new Response(null, { status: 404 })
  const origin = request.headers.get('origin')
  if (origin && origin !== 'https://chatgpt.com' && origin !== settings.origin) return new Response(null, { status: 403 })
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) return new Response(null, { status: 415 })
  const raw = await readBoundedBody(request, 32 * 1024).then(bytes => JSON.parse(bytes.toString('utf8'))).catch(() => null)
  const parsed = rpc.safeParse(raw)
  if (!parsed.success) return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }, { status: 400 })
  const { id, method, params } = parsed.data
  if (id === undefined) return new Response(null, { status: 202 })
  const success = (result: object) => Response.json({ jsonrpc: '2.0', id, result }, { headers: { 'Cache-Control': 'no-store' } })
  const failure = (message: string) => success({ isError: true, content: [{ type: 'text', text: message }] })
  if (method === 'initialize') {
    const supported = ['2025-11-25', '2025-06-18', '2025-03-26']
    const offered = String(params?.protocolVersion ?? '')
    return success({ protocolVersion: supported.includes(offered) ? offered : supported[0], capabilities: { tools: {} },
      serverInfo: { name: 'arkus-chatgpt-bridge', version: '1.0.0' } })
  }
  if (method === 'ping') return success({})
  if (method === 'tools/list') return success({ tools: [tool] })
  if (method !== 'tools/call' || params?.name !== tool.name) {
    return Response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
  }

  const challenge = `Bearer resource_metadata="${settings.origin}/.well-known/oauth-protected-resource", scope="${importScope}"`
  const editorId = tokenEditor(request.headers, settings)
  if (!editorId) return success({ isError: true, content: [{ type: 'text', text: 'Connect your ARKUS editor account first.' }],
    _meta: { 'mcp/www_authenticate': [challenge] } })

  const payload = await getPayload({ config })
  const findUser = (userId: number) => payload.findByID({ collection: 'users', id: userId, depth: 0, overrideAccess: true, disableErrors: true })
  const editor = await findUser(editorId)
  if (!managesNews(editor)) return failure('This connection requires active ARKUS editor access.')
  const importerId = Number(process.env.CHATGPT_IMPORT_USER_ID)
  const importer = Number.isSafeInteger(importerId) && importerId > 0 ? await findUser(importerId) : null
  if (importer?.role !== 'chatgpt-import' || importer.publishNews) return failure('The connector import account is inactive.')
  const inputFiles = inputs.safeParse(params?.arguments)
  if (!inputFiles.success) return failure('Choose one article JSON file and one illustration.')
  const time = Date.now()
  // Reserve one request per editor every five seconds before fetching any files.
  for (const [actor, expires] of limits) if (expires <= time) limits.delete(actor)
  if (limits.has(editorId)) return failure('Wait a few seconds before retrying the import.')
  limits.set(editorId, time + 5000)

  let outcome = 'failed'
  let externalId: string | undefined
  let stage = 'attachment_origin'
  let rejectedAttachments: Record<string, ReturnType<typeof attachmentOrigin>> | undefined
  try {
    const files = inputFiles.data
    const articleUrl = URL.parse(files.article.download_url)
    const imageUrl = URL.parse(files.illustration.download_url)
    if (!isChatGPTFileUrl(articleUrl) || !isChatGPTFileUrl(imageUrl)) {
      rejectedAttachments = { article: attachmentOrigin(articleUrl), illustration: attachmentOrigin(imageUrl) }
      throw new APIError('Choose files from ChatGPT.', 422)
    }
    stage = 'download'
    const [json, image] = await Promise.all([download(articleUrl, 512 * 1024), download(imageUrl, 8 * 1024 * 1024)])
    stage = 'validation'
    const input = await validateImportPackage(json.toString('utf8'), new File([new Uint8Array(image)], files.illustration.file_name ?? 'illustration'))
    externalId = input.article.externalId
    stage = 'import'
    const result = await importChatGPTArticle(payload, importer, input)
    outcome = result.outcome
    const editorUrl = new URL(result.editorPath, settings.origin).href
    return success({ structuredContent: { id: result.id, status: result.status, outcome, editorUrl },
      content: [{ type: 'text', text: `Draft available at ${editorUrl}` }] })
  } catch (error) {
    return failure(error instanceof APIError && error.isPublic ? error.message : 'The import could not be saved. Retry with the same package.')
  } finally {
    const entry = { at: new Date().toISOString(), channel: 'mcp', editorId, actor: importer.id, externalId, stage, outcome, rejectedAttachments }
    await appendFile(process.env.CHATGPT_IMPORT_LOG_PATH ?? path.resolve('data', 'chatgpt-import.ndjson'), JSON.stringify(entry) + '\n',
      { mode: 0o600 }).catch(() => payload.logger.error(entry, 'Could not save the connector import log'))
  }
}
