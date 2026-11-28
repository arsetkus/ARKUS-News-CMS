import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { redirect } from 'next/navigation'
import { newsroomSession } from '@/server/newsroom'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { user } = await newsroomSession()
  if (!user) redirect('/admin/login?redirect=%2Fnewsroom%2Fandroid')

  const apkPath = process.env.ARKUS_ANDROID_APK
  if (!apkPath) return new Response('The Android APK is unavailable.', { status: 404 })
  const apk = await readFile(resolve(apkPath)).catch(error => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!apk) return new Response('The Android APK is unavailable.', { status: 404 })

  return new Response(Uint8Array.from(apk), { headers: {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': 'attachment; filename="Newsroom-Android.apk"',
    'Content-Length': String(apk.byteLength),
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  } })
}
