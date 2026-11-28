import config from '@payload-config'
import { APIError, getPayload } from 'payload'
import { aiSettingsInput } from '@/ai-settings'
import { publicAISettings, saveAISettings } from '@/server/ai-provider-settings'
import { readBoundedBody } from '@/server/chatgpt-import'

const headers = { 'Cache-Control': 'private, no-store' }
const reply = (data: object, status = 200) => Response.json(data, { headers, status })

export async function GET(request: Request) {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (user?.role !== 'admin') return reply({ error: 'Administrator access is required.' }, 403)
  return reply(await publicAISettings(payload))
}

export async function PUT(request: Request) {
  const origin = process.env.ARKUS_ORIGIN || new URL(request.url).origin
  if (request.headers.get('origin') !== origin) return reply({ error: 'Invalid request origin.' }, 403)
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: request.headers })
  if (user?.role !== 'admin') return reply({ error: 'Administrator access is required.' }, 403)
  const input = await readBoundedBody(request, 64 * 1024).then(body => JSON.parse(body.toString('utf8'))).catch(() => null)
  const parsed = aiSettingsInput.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return reply({ error: [issue?.path.join('.'), issue?.message].filter(Boolean).join(' — ') || 'Invalid AI settings.' }, 422)
  }
  try {
    return reply(await saveAISettings(payload, parsed.data.revision, parsed.data.providers))
  } catch (error) {
    if (error instanceof APIError && error.status < 500) return reply({ error: error.message }, error.status)
    payload.logger.error('Could not save AI provider settings')
    return reply({ error: 'AI settings could not be saved.' }, 500)
  }
}
