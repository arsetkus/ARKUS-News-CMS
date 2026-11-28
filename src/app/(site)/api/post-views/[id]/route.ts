import config from '@payload-config'
import { getPayload } from 'payload'
import { recordPostView } from '@/server/post-views'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const url = new URL(request.url)
  const expectedOrigin = process.env.ARKUS_ORIGIN ?? `${url.protocol}//${request.headers.get('host') ?? url.host}`
  if (request.headers.get('origin') !== expectedOrigin) return new Response(null, { status: 403 })
  const { id } = await params
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return new Response(null, { status: 400 })
  const payload = await getPayload({ config })
  await recordPostView(payload, Number(id))
  return new Response(null, { status: 204 })
}
