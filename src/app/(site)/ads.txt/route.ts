import { adsensePublisher, portalSettings } from '@/server/portal'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [publisher, settings] = await Promise.all([adsensePublisher(), portalSettings()])
  const lines = new Set<string>()
  if (settings.adsEnabled && publisher) lines.add(`google.com, ${publisher.slice(3)}, DIRECT, f08c47fec0942fa0`)
  if (settings.adsEnabled) {
    for (const line of (process.env.ARKUS_ADS_TXT ?? '').split('\n').map(entry => entry.trim()).filter(Boolean)) {
      lines.add(line)
    }
  }
  return new Response(lines.size ? [...lines].join('\n') + '\n' : '', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
