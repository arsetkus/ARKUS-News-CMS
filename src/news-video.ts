const localVideoPath = /^\/(?:arsip|demo-videos)\/[a-z0-9._-]+\.(mp4|webm|ogv)$/i
const youtubeHosts = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'www.youtube-nocookie.com'])
const youtubeID = /^[a-zA-Z0-9_-]{11}$/
const facebookHosts = new Set(['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com'])
const facebookReelPath = /^\/reel\/([0-9]{1,25})\/?$/
const linkOnlyFragment = '#arkus-link-only'

type YoutubeVideo = { kind: 'youtube'; source: string; id: string; portrait: boolean; thumbnail: string; embed: string }
type FacebookReel = { kind: 'facebook'; source: string; embed: string; portrait: true; linkOnly: boolean }
type NewsVideo = YoutubeVideo | FacebookReel | { kind: 'file' | 'external'; source: string }

function youtubeVideo(url: URL): YoutubeVideo | undefined {
  if (url.port || !['https:', 'http:'].includes(url.protocol)) return
  const segments = url.pathname.split('/').filter(Boolean)
  const [route, value] = segments
  const shortLink = url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be'
  if (!shortLink && !youtubeHosts.has(url.hostname)) return

  const id = shortLink && segments.length === 1 ? route :
    !shortLink && route === 'watch' && segments.length === 1 ? url.searchParams.get('v') :
      !shortLink && ['shorts', 'live', 'embed', 'v'].includes(route) && segments.length === 2 ? value : undefined
  if (!id || !youtubeID.test(id)) return
  return {
    kind: 'youtube', source: url.href, id, portrait: !shortLink && route === 'shorts',
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`,
  }
}

function facebookReel(url: URL): FacebookReel | undefined {
  if (url.port || !facebookHosts.has(url.hostname)) return
  const match = facebookReelPath.exec(url.pathname)
  if (!match) return
  const source = `https://www.facebook.com/reel/${match[1]}/`
  const options = new URLSearchParams({
    href: source, show_text: 'false', autoplay: 'true', allowfullscreen: 'true',
  })
  return { kind: 'facebook', source, embed: `https://www.facebook.com/plugins/video.php?${options}`,
    portrait: true, linkOnly: url.hash === linkOnlyFragment }
}

export function newsVideo(value?: string | null): NewsVideo | undefined {
  const source = value?.trim()
  if (!source || /[\s\\]/.test(source)) return
  if (localVideoPath.test(source)) return { source, kind: 'file' }
  if (!/^https?:\/\//i.test(source)) return
  try {
    const url = new URL(source)
    if (url.username || url.password) return
    return youtubeVideo(url) ?? facebookReel(url)
      ?? { source: url.href, kind: /\.(mp4|webm|ogv)$/i.test(url.pathname) ? 'file' : 'external' }
  } catch {
    return
  }
}

export function youtubeThumbnail(value?: string | null) {
  const video = newsVideo(value)
  return video?.kind === 'youtube' ? video.thumbnail : undefined
}

export function facebookReelURL(video: FacebookReel, linkOnly: boolean) {
  return linkOnly ? video.source + linkOnlyFragment : video.source
}
