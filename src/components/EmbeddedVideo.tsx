'use client'

import { useState } from 'react'
import { ExternalNewsImage } from './ExternalNewsImage'

export function EmbeddedVideo({ title, embed, source, thumbnail, portrait, kind }: {
  title: string; embed: string; source: string; thumbnail?: string | null; portrait: boolean; kind: 'youtube' | 'facebook'
}) {
  const [playing, setPlaying] = useState(false)
  const platform = kind === 'facebook' ? 'Facebook' : 'YouTube'
  return <div className="embedded-player" data-format={portrait ? 'short' : 'wide'}>
    <div className="embedded-stage">
      {playing
        ? <iframe src={embed} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        : <button type="button" className="embedded-play-button" aria-label={`Play video: ${title}`} onClick={() => setPlaying(true)}>
          {thumbnail && <ExternalNewsImage src={thumbnail} alt="" />}
          <span className="video-play" aria-hidden="true" />
        </button>}
    </div>
    <a className="embedded-source" href={source} target="_blank" rel="noopener noreferrer">Open on {platform}</a>
  </div>
}
