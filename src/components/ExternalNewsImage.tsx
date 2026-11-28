'use client'

import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from 'react'
import { defaultNewsImage } from '@/default-image'

export function ExternalNewsImage({ src, ...props }: ComponentPropsWithoutRef<'img'>) {
  const [unavailable, setUnavailable] = useState(false)
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (image.current?.complete && !image.current.naturalWidth) setUnavailable(true)
  }, [])
  return <img {...props} ref={image} src={unavailable ? defaultNewsImage : src}
    srcSet={unavailable ? undefined : props.srcSet} onError={unavailable ? undefined : () => setUnavailable(true)} />
}
