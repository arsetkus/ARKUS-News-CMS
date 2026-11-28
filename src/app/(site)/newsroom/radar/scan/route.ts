import { newsroomSession } from '@/server/newsroom'
import { queueRadarScan, radarConnected } from '@/server/radar'

export async function POST(request: Request) {
  const origin = process.env.ARKUS_ORIGIN ?? new URL(request.url).origin
  if (request.headers.get('origin') !== origin) return Response.json(null, { status: 403 })
  const { user } = await newsroomSession()
  if (user?.role !== 'admin') return Response.json(null, { status: 403 })
  if (!radarConnected()) return Response.json({ error: 'News Radar is disconnected.' }, { status: 503 })
  queueRadarScan()
  return Response.redirect(new URL('/newsroom/radar', origin), 303)
}
