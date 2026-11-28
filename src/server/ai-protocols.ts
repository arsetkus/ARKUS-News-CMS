import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList } from 'node:net'
import { aiEndpoint } from '@/ai-settings'
import type { RuntimeProvider } from './ai-provider-settings'

const blocked = new BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['192.88.99.0', 24],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) blocked.addSubnet(address, prefix, 'ipv4')
blocked.addSubnet('2001::', 23, 'ipv6')
blocked.addSubnet('2001:db8::', 32, 'ipv6')
blocked.addSubnet('2002::', 16, 'ipv6')
blocked.addSubnet('3fff::', 20, 'ipv6')
const globalIPv6 = new BlockList()
globalIPv6.addSubnet('2000::', 3, 'ipv6')

async function postJSON(endpoint: string, headers: Record<string, string>, data: object, signal: AbortSignal) {
  const url = aiEndpoint(endpoint)
  if (!url) throw new Error('Invalid AI endpoint.')
  const addresses = await lookup(url.hostname, { all: true })
  const target = addresses.find(({ address, family }) => family === 4
    ? !blocked.check(address, 'ipv4')
    : globalIPv6.check(address, 'ipv6') && !blocked.check(address, 'ipv6'))
  if (!target) throw new Error('AI endpoint does not resolve to a public address.')
  signal.throwIfAborted()
  const body = JSON.stringify(data)

  // Connect to the address validated above and retain the endpoint hostname for TLS and HTTP.
  return new Promise<{ status: number; result?: ProviderResult }>((resolve, reject) => {
    const outgoing = request({
      hostname: target.address, servername: url.hostname, path: url.pathname, method: 'POST',
      agent: false, signal, headers: { ...headers, Host: url.host, 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body) },
    }, async response => {
      const status = response.statusCode ?? 502
      if (status < 200 || status >= 300) {
        resolve({ status })
        response.destroy()
        return
      }
      try {
        const chunks: Buffer[] = []
        let bytes = 0
        for await (const chunk of response as AsyncIterable<Buffer>) {
          bytes += chunk.length
          if (bytes > 1_048_576) throw new Error('AI response too large.')
          chunks.push(chunk)
        }
        resolve({ status, result: JSON.parse(Buffer.concat(chunks).toString('utf8')) as ProviderResult })
      } catch (error) { reject(error) }
    })
    outgoing.on('error', reject)
    outgoing.end(body)
  })
}

type ProviderResult = {
  status?: string
  output?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>
  choices?: Array<{ finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }>
  stop_reason?: string
  content?: Array<{ type: string; text?: string }>
  candidates?: Array<{ finishReason?: string; content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>
}

export async function requestAIProvider(provider: RuntimeProvider, source: string, instructions: string,
  schema: object, tokens: number, signal: AbortSignal, send = postJSON) {
  const message = { role: 'user', content: source }
  let endpoint = provider.endpoint
  let headers: Record<string, string> = provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}
  let data: object
  switch (provider.format) {
    case 'chat':
      data = {
        model: provider.model, [provider.tokenField]: tokens,
        ...(provider.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        messages: [{ role: 'system', content: instructions }, message],
      }
      break
    case 'responses':
      data = {
        model: provider.model, store: false, max_output_tokens: tokens, instructions, input: source,
        text: { format: { type: 'json_schema', name: 'arkus_editorial', strict: true, schema } },
      }
      break
    case 'anthropic':
      headers = { 'anthropic-version': '2023-06-01', ...(provider.apiKey ? { 'x-api-key': provider.apiKey } : {}) }
      data = { model: provider.model, max_tokens: tokens, system: instructions, messages: [message] }
      break
    case 'gemini':
      endpoint = endpoint.replaceAll('{model}', encodeURIComponent(provider.model))
      headers = provider.apiKey ? { 'x-goog-api-key': provider.apiKey } : {}
      data = {
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: source }] }],
        generationConfig: { maxOutputTokens: tokens, responseMimeType: 'application/json' },
      }
      break
  }

  const { status, result } = await send(endpoint, headers, data, signal)
  if (!result) return { status }
  let text: string | null | false | undefined
  switch (provider.format) {
    case 'chat': {
      const choice = result.choices?.[0]
      text = choice?.finish_reason === 'stop' && !choice.message?.refusal && choice.message?.content
      break
    }
    case 'responses': {
      const content = result.output?.filter(item => item.type === 'message').flatMap(item => item.content ?? [])
      text = result.status === 'completed' && !content?.some(item => item.type === 'refusal') &&
        content?.filter(item => item.type === 'output_text').map(item => item.text ?? '').join('')
      break
    }
    case 'anthropic':
      text = (result.stop_reason === 'end_turn' || result.stop_reason === 'stop_sequence') &&
        result.content?.filter(part => part.type === 'text').map(part => part.text ?? '').join('')
      break
    case 'gemini': {
      const candidate = result.candidates?.[0]
      text = candidate?.finishReason === 'STOP' &&
        candidate.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('')
      break
    }
  }
  return { status, text: text || undefined }
}
