'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

export function MgidWidget({ widgetId, scriptURL }: { widgetId: string; scriptURL: string }) {
  const pathname = usePathname()
  const initialized = useRef<string | null>(null)
  const placement = JSON.stringify([pathname, widgetId, scriptURL])

  useEffect(() => {
    if (initialized.current === placement) return
    initialized.current = placement
    const host = window as Window & { _mgq?: string[][] }
    const queue = host._mgq ??= []
    queue.push(['_mgc.load'])
  }, [placement])

  return <>
    <script async src={scriptURL} />
    <div key={placement} data-type="_mgwidget" data-widget-id={widgetId} />
  </>
}

