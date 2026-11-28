'use client'

import { useEffect, useRef } from 'react'

export function Adsense({ publisher, slot }: { publisher: string; slot: string }) {
  const unit = useRef<HTMLModElement>(null)
  useEffect(() => {
    if (!unit.current || unit.current.dataset.requested) return
    const adsWindow = window as Window & { adsbygoogle?: object[] }
    unit.current.dataset.requested = 'true'
    try { (adsWindow.adsbygoogle ??= []).push({}) } catch { /* Ad blockers can prevent a slot from initializing. */ }
  }, [])

  return <ins ref={unit} className="adsbygoogle" style={{ display: 'block' }} data-ad-client={publisher}
    data-ad-slot={slot} data-ad-format="auto" data-full-width-responsive="true" />
}
