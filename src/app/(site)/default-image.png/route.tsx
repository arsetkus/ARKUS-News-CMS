import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'

export async function GET() {
  const logo = await readFile(join(process.cwd(), 'public', 'arkus-logo.png'))
  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', background: '#141414', color: '#1f1a17', borderTop: '12px solid #ffcc00', borderBottom: '12px solid #1f1a17' }}>
      <img src={`data:image/png;base64,${logo.toString('base64')}`} alt="ARKUS News CMS" width={504} height={144} />
    </div>,
    { width: 1200, height: 630 },
  )
}
