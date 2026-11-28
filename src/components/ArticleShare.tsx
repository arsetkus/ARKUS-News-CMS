'use client'

import { useState } from 'react'

type Feedback = { message: string; manual?: boolean; instagram?: boolean }

function ShareLink({ name, href }: { name: string; href: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{name}</a>
}

export function ArticleShare({ title, url }: { title: string; url: string }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const headline = title.replace(/\s+/g, ' ').trim()
  const xHeadline = Array.from(headline).slice(0, 120).join('')
  const urls = {
    facebook: `https://www.facebook.com/sharer/sharer.php?${new URLSearchParams({ u: url })}`,
    threads: `https://www.threads.com/intent/post?${new URLSearchParams({ text: headline, url })}`,
    x: `https://x.com/intent/tweet?${new URLSearchParams({ text: xHeadline, url })}`,
    whatsapp: `https://wa.me/?${new URLSearchParams({ text: `${headline}\n${url}` })}`,
    telegram: `https://t.me/share/url?${new URLSearchParams({ url, text: headline })}`,
    email: `mailto:?subject=${encodeURIComponent(headline)}&body=${encodeURIComponent(`${headline}\r\n\r\n${url}`)}`,
  }

  async function copyLink(instagram = false) {
    try {
      await navigator.clipboard.writeText(url)
      setFeedback({ message: instagram ? 'Link copied. Paste it into Instagram.' : 'Article link copied.', instagram })
    } catch {
      setFeedback({
        message: instagram ? 'Copy the link below and paste it into Instagram.' : 'Copy the link from the field below.',
        manual: true,
        instagram,
      })
    }
  }

  async function shareOnInstagram() {
    const data = { title: headline, url }
    if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(data))) {
      try {
        await navigator.share(data)
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    await copyLink(true)
  }

  return <section className="article-share" aria-labelledby="bagikan-artikel">
    <h2 id="bagikan-artikel">Share article</h2>
    <div className="article-share-actions">
      <ShareLink name="Facebook" href={urls.facebook} />
      <button type="button" onClick={shareOnInstagram}>Instagram</button>
      <ShareLink name="Threads" href={urls.threads} />
      <ShareLink name="X" href={urls.x} />
      <ShareLink name="WhatsApp" href={urls.whatsapp} />
      <ShareLink name="Telegram" href={urls.telegram} />
      <a href={urls.email}>Email</a>
      <button type="button" className="article-share-copy" onClick={() => copyLink()}>Copy link</button>
    </div>
    <p className="article-share-feedback" role="status">
      {feedback?.message}{feedback?.instagram && <> <ShareLink name="Open Instagram" href="https://www.instagram.com/" /></>}
    </p>
    {feedback?.manual && <input className="article-share-url" aria-label="Article link to copy" type="url"
      readOnly value={url} autoFocus onFocus={event => event.currentTarget.select()} />}
  </section>
}
