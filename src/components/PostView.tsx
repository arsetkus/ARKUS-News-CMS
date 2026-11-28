'use client'

import { useEffect } from 'react'

const pending = new Set<number>()
const viewInterval = 30 * 60_000

export function PostView({ id }: { id: number }) {
  useEffect(() => {
    const key = `arkus:view:${id}`
    async function countVisibleView() {
      if (document.visibilityState !== 'visible' || pending.has(id)) return
      try {
        if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < viewInterval) return
      } catch { /* Storage can be disabled in some browsers. */ }

      pending.add(id)
      try {
        const response = await fetch(`/api/post-views/${id}`, { method: 'POST', keepalive: true })
        if (response.ok) sessionStorage.setItem(key, String(Date.now()))
      } catch { /* View logging should not interrupt reading the article. */ }
      finally { pending.delete(id) }
    }
    void countVisibleView()
    document.addEventListener('visibilitychange', countVisibleView)
    return () => document.removeEventListener('visibilitychange', countVisibleView)
  }, [id])
  return null
}
