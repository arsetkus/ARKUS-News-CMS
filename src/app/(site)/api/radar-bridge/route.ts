import { authorizeRadar, finishRadarJob, nextRadarJob, radarRequest } from '@/server/radar'
import { claimRadarDraft, finishRadarDraft, radarEvidence } from '@/server/radar-drafts'
import { portalCategories } from '@/server/portal'
import { rewriteRadar, RewriteError } from '@/server/rewrite'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  const length = Number(request.headers.get('content-length'))
  if (!Number.isInteger(length) || length <= 0 || length > 100_000) return Response.json(null, { status: 413 })
  const body = Buffer.from(await request.arrayBuffer())
  if (body.length !== length) return Response.json(null, { status: 400 })
  if (!authorizeRadar(request, body)) return Response.json(null, { status: 401 })
  let json: unknown
  try { json = JSON.parse(body.toString('utf8')) } catch { return Response.json(null, { status: 400 }) }
  const input = radarRequest.safeParse(json)
  if (!input.success) return Response.json(null, { status: 422 })
  if (input.data.action === 'poll') return Response.json({ job: nextRadarJob() })
  if (input.data.action === 'draft') {
    const job = claimRadarDraft()
    if (!job) return Response.json({ processed: false })
    const sources = radarEvidence(job.item, job.social)
    if (sources.length < 2) {
      finishRadarDraft(job, { note: 'Two independent sources with sufficient evidence are required.' })
    } else {
      try {
        const article = await rewriteRadar(job.item.title, sources, await portalCategories())
        finishRadarDraft(job, article ? { article } : { note: 'The available sources do not sufficiently corroborate the main facts.' })
      } catch (error) {
        console.warn('Radar AI could not generate a draft', job.batch, job.topic,
          error instanceof RewriteError ? error.status : error instanceof Error ? error.name : 'UnknownError')
        finishRadarDraft(job, { note: 'AI could not process the available evidence.', failed: true })
      }
    }
    return Response.json({ processed: true })
  }
  return finishRadarJob(input.data) ? Response.json({ ok: true }) : Response.json(null, { status: 409 })
}
