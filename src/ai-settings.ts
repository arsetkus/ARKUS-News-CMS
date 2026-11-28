import { z } from 'zod'

export const aiFormats = [
  ['chat', 'OpenAI-compatible Chat Completions'],
  ['responses', 'OpenAI-compatible Responses'],
  ['anthropic', 'Anthropic Messages'],
  ['gemini', 'Gemini GenerateContent'],
] as const

export const endpointExamples: Record<(typeof aiFormats)[number][0], string> = {
  chat: 'https://api.example.com/v1/chat/completions',
  responses: 'https://api.openai.com/v1/responses',
  anthropic: 'https://api.anthropic.com/v1/messages',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent',
}

export function aiEndpoint(value: string) {
  const url = URL.parse(value)
  if (url?.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])$/i.test(url.hostname)) return
  return url
}

const provider = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(80),
  format: z.enum(['chat', 'responses', 'anthropic', 'gemini']),
  endpoint: z.string().trim().max(500).refine(value => Boolean(aiEndpoint(value)), 'Use a public HTTPS endpoint without credentials, query parameters, or a fragment.'),
  model: z.string().trim().min(1).max(160),
  enabled: z.boolean(),
  jsonMode: z.boolean(),
  tokenField: z.enum(['max_tokens', 'max_completion_tokens']),
  apiKey: z.string().trim().max(4096).refine(value => !/[\r\n\x00]/.test(value)),
  clearKey: z.boolean(),
})

export const aiSettingsInput = z.object({
  revision: z.number().int().nonnegative(),
  providers: z.array(provider).max(8).refine(rows => new Set(rows.map(row => row.id)).size === rows.length,
    'Each provider must have a unique ID.'),
})
export type AIProviderInput = z.infer<typeof provider>
export type AIProviderPublic = Omit<AIProviderInput, 'apiKey' | 'clearKey'> & { hasKey: boolean }
