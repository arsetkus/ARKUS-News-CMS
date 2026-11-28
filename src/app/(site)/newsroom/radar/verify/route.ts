import { newsroomSession } from '@/server/newsroom'
import { radarVerification, recordRadarVerification } from '@/server/radar-drafts'

export async function POST(request: Request) {
  const origin = process.env.ARKUS_ORIGIN ?? new URL(request.url).origin
  if (request.headers.get('origin') !== origin) return new Response(null, { status: 403 })
  const { user } = await newsroomSession()
  if (user?.role !== 'admin') return new Response(null, { status: 403 })
  const length = Number(request.headers.get('content-length'))
  if (!Number.isInteger(length) || length <= 0 || length > 12_000) return new Response(null, { status: 413 })
  const form = await request.formData().catch(() => null)
  const input = radarVerification.safeParse(form ? Object.fromEntries(form) : null)
  const target = new URL('/newsroom/radar', origin)
  target.searchParams.set('verify',
    input.success && recordRadarVerification(input.data, user.id) ? 'saved' : 'invalid')
  return Response.redirect(target, 303)
}
