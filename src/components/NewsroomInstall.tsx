'use client'

import { useEffect, useState } from 'react'

type InstallEvent = Event & { prompt: () => Promise<{ outcome: string }> }

export function NewsroomInstall({ androidDownload }: { androidDownload: boolean }) {
  const [prompt, setPrompt] = useState<InstallEvent>()
  const [installed, setInstalled] = useState(false)
  const [help, setHelp] = useState(false)

  useEffect(() => {
    const display = matchMedia('(display-mode: standalone)')
    const refresh = () => setInstalled(display.matches || navigator.userAgent.includes('ArkusNewsroomAndroid/') ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone))
    const ready = (event: Event) => { event.preventDefault(); setPrompt(event as InstallEvent) }
    const done = () => { setPrompt(undefined); setInstalled(true) }
    refresh()
    display.addEventListener('change', refresh)
    window.addEventListener('beforeinstallprompt', ready)
    window.addEventListener('appinstalled', done)
    if ('serviceWorker' in navigator) void navigator.serviceWorker.register('/newsroom-sw.js', { scope: '/newsroom' }).catch(() => {})
    return () => {
      display.removeEventListener('change', refresh)
      window.removeEventListener('beforeinstallprompt', ready)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  if (installed) return null
  return <div className="newsroom-install">
    <button className="outline-button" aria-expanded={help} onClick={async () => {
      if (!prompt) { setHelp(value => !value); return }
      const result = await prompt.prompt().catch(() => undefined)
      setPrompt(undefined)
      if (result?.outcome === 'accepted') setInstalled(true)
      else setHelp(true)
    }}>Install app</button>
    {help && <div className="newsroom-install-help">
      {androidDownload && <a className="outline-button" href="/newsroom/android">Download Android APK</a>}
      <p>Open your browser menu and select Install App or Add to Home Screen.</p>
    </div>}
  </div>
}
