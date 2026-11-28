import { z } from 'zod'
import { newsVideo } from '@/news-video'
import { RewriteError } from './rewrite'

const metadata = z.object({
  items: z.array(z.object({ snippet: z.object({ title: z.string(), description: z.string(), channelTitle: z.string() }) })),
})

export async function youtubeDescription(videoURL: string, pasted: string, title?: string) {
  const video = newsVideo(videoURL)
  if (video?.kind !== 'youtube') throw new RewriteError('Enter a link to a single YouTube video.', 422)
  let description = pasted.trim()
  let videoTitle = title?.trim()
  let channel: string | undefined
  if (!description) {
    const key = process.env.YOUTUBE_DATA_API_KEY
    if (!key) throw new RewriteError('Automatic lookup is unavailable. Paste the video description to continue.', 422)
    const url = new URL('https://www.googleapis.com/youtube/v3/videos')
    url.search = new URLSearchParams({ id: video.id, part: 'snippet', fields: 'items(snippet(title,description,channelTitle))' }).toString()
    const response = await fetch(url, { headers: { 'X-Goog-Api-Key': key }, redirect: 'error', signal: AbortSignal.timeout(8_000) })
      .catch(() => null)
    if (!response?.ok) throw new RewriteError('Could not fetch the description. Paste it to continue.', 502)
    const result = metadata.safeParse(await response.json().catch(() => null))
    const snippet = result.success ? result.data.items[0]?.snippet : undefined
    if (!snippet) throw new RewriteError('The public description is unavailable. Paste it to continue.', 422)
    description = snippet.description
    videoTitle = snippet.title
    channel = snippet.channelTitle
  }
  const facts = description.replace(/https?:\/\/\S+|[#@]\S+/gu, '').trim()
  if (facts.length < 35 || facts.split(/\s+/u).length < 6) {
    throw new RewriteError('The description has too little information for an article. Add verified facts.', 422)
  }
  return {
    url: `https://www.youtube.com/watch?v=${video.id}`,
    source: JSON.stringify({ title: videoTitle?.slice(0, 300), channel: channel?.slice(0, 200), description: description.slice(0, 10000) }),
  }
}
