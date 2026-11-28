'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function StickySidebar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const sidebar = ref.current
    if (!sidebar) return

    const updateHeight = () => {
      sidebar.style.setProperty('--portal-sidebar-height', `${sidebar.getBoundingClientRect().height}px`)
    }

    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(sidebar, { box: 'border-box' })
    return () => observer.disconnect()
  }, [])

  return <aside ref={ref} className="portal-sidebar" aria-labelledby="opini-sidebar">{children}</aside>
}
