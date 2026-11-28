'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { articleBodyLimit } from '@/article-body'
import { articleSummaryLimit, shortArticleSummary } from '@/article-summary'
import { articleHasText, richArticleBlocks } from '@/article-rich-text'
import { formatKeywords, type AIArticle, type Channel, type DeskArticle, type SEOSuggestions } from '@/news'
import { ArticleBody } from './ArticleBody'
import { VisualArticleEditor } from './VisualArticleEditor'
import { imageTypes, uploadPhoto } from './photo-upload'
import { facebookReelURL, newsVideo } from '@/news-video'

const blankArticle: DeskArticle = {
  title: '', summary: '', dateline: '', body: '', category: 'national', relatedKeywords: '', checks: [],
}

type Mode = 'rewrite' | 'seo' | 'draft' | 'publish' | 'upload' | 'youtube'
type SaveResult = { id: number; revision: string; published: boolean; scheduled: boolean; url: string }
type InitialDesk = SaveResult & { article: DeskArticle; coverURL?: string; aiAssisted: boolean }
async function submit<T>(body: object): Promise<T> {
  const response = await fetch('/newsroom/api', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'The service did not respond. Try again.')
  return result as T
}

export function Desk({ publishAllowed, aiConfigured, channels, reporters, currentByline, initial, suggestion }: {
  publishAllowed: boolean; aiConfigured: boolean; channels: [Channel, string][]; initial?: InitialDesk
  reporters?: { id: number; name: string }[]
  currentByline?: string | null
  suggestion?: { title: string; source: string; draft?: DeskArticle }
}) {
  const [source, setSource] = useState(suggestion?.source ?? '')
  const [sourceChannel, setSourceChannel] = useState('')
  const [videoDescription, setVideoDescription] = useState('')
  const [article, setArticle] = useState(initial?.article ?? {
    ...blankArticle, title: suggestion?.title ?? '', ...suggestion?.draft, author: reporters?.[0]?.id,
  })
  const [record, setRecord] = useState<SaveResult | undefined>(initial)
  const [busy, setBusy] = useState<Mode | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [aiAssisted, setAiAssisted] = useState(initial?.aiAssisted ?? Boolean(suggestion?.draft))
  const [preview, setPreview] = useState(false)
  const [coverURL, setCoverURL] = useState(initial?.coverURL)
  const [photoAlt, setPhotoAlt] = useState('')
  const [file, setFile] = useState<File>()
  const submissionId = useRef<string | undefined>(undefined)
  const locked = Boolean(busy)
  const video = newsVideo(article.videoURL)
  const published = record?.published ?? false

  function updateArticle<K extends keyof DeskArticle>(key: K, value: DeskArticle[K]) {
    setArticle(current => ({ ...current, [key]: value }))
  }

  async function run(mode: Mode, action: () => Promise<void>) {
    setBusy(mode)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'An error occurred.')
    } finally {
      setBusy(null)
    }
  }

  async function save(current: DeskArticle, publish: boolean, usedAI: boolean) {
    if (current.body.length > articleBodyLimit) throw new Error('The article body has reached the character limit.')
    const input = record
      ? { action: 'edit', id: record.id, revision: record.revision }
      : { action: 'save', submissionId: submissionId.current ??= crypto.randomUUID() }
    const result = await submit<SaveResult>({ ...input, article: current, publish, aiAssisted: usedAI })
    setRecord(result)
    setNotice(result.scheduled ? 'Scheduled article changes saved.'
      : result.published ? published ? 'Changes are live.' : 'Article published.'
      : 'Draft saved.')
  }

  function generate(publish: boolean) {
    if (articleHasText(article.body) && !window.confirm('Replace the article in the editor with the AI output?')) return
    void run('rewrite', async () => {
      const { article: rewritten } = await submit<{ article: AIArticle }>({
        action: 'rewrite', source, category: sourceChannel || undefined,
      })
      const { keywords, ...draft } = rewritten
      const next = { ...article, ...draft, relatedKeywords: formatKeywords(keywords) }
      setArticle(next)
      setAiAssisted(true)
      setPreview(false)
      if (publish && rewritten.checks.length === 0) {
        setBusy('publish')
        await save(next, true, true)
      } else {
        setNotice(publish ? 'Review the verification notes before publishing.' : 'The article is ready for review.')
      }
    })
  }

  function generateSEO() {
    void run('seo', async () => {
      const body = richArticleBlocks(article.body).map(block => block.text).filter(Boolean).join('\n\n')
      const input = [article.title, article.summary, body || source].filter(Boolean).join('\n\n').trim().slice(0, 22000)
      if (input.length < 60) throw new Error('Enter an article or reporting notes first.')
      const { seo } = await submit<{ seo: SEOSuggestions }>({ action: 'seo', source: input })
      const { keywords, ...fields } = seo
      setArticle(current => ({ ...current, ...fields, relatedKeywords: formatKeywords(keywords) }))
      setNotice('Tags and SEO are ready for review. Save the article to apply them.')
    })
  }

  function generateVideo() {
    if (articleHasText(article.body) && !window.confirm('Replace the current article with a draft based on the video description?')) return
    void run('youtube', async () => {
      const { article: result } = await submit<{ article: AIArticle }>({
        action: 'youtube', videoURL: article.videoURL, description: videoDescription, title: article.title,
      })
      const { keywords, ...draft } = result
      setArticle(current => ({ ...current, ...draft, relatedKeywords: formatKeywords(keywords) }))
      setAiAssisted(true)
      setPreview(false)
      setNotice('The video description draft is ready for review.')
    })
  }

  function uploadCover() {
    if (!file) return
    void run('upload', async () => {
      const doc = await uploadPhoto(file, photoAlt.trim() || article.title.trim().slice(0, 250) || file.name.slice(0, 250))
      updateArticle('cover', doc.id)
      setCoverURL(doc.sizes?.thumbnail?.url || doc.url)
      setFile(undefined)
      setNotice('The photo is ready. Save the article to apply the change.')
    })
  }

  function finalize(publish: boolean) {
    void run(publish ? 'publish' : 'draft', async () => {
      if (!article.title.trim()) throw new Error('Enter a title before saving the article.')
      if (publish && (!article.summary.trim() || !articleHasText(article.body))) {
        throw new Error('Enter a summary and article body before publishing.')
      }
      await save(article, publish, aiAssisted)
    })
  }

  return <>
    {error && <div className="desk-message desk-error" role="alert">{error}</div>}
    {(notice || busy) && <div className="desk-message" role="status">
      {busy === 'rewrite' ? 'AI is editing the article…' : busy === 'youtube' ? 'AI is processing the video description…' : busy === 'upload' ? 'Uploading and optimizing the photo…'
        : busy === 'seo' ? 'AI is generating tags and SEO…'
        : busy === 'publish' ? 'Saving article…' : busy === 'draft' ? 'Saving draft…' : notice}
      {!busy && record && (record.published && !record.scheduled ? <Link href={record.url}>Open article</Link>
        : !initial && <Link href={`/newsroom/${record.id}`}>Open saved article</Link>)}
    </div>}
    <div className="desk-grid newsroom-editor" aria-busy={locked}>
      <section className="desk-panel" aria-labelledby="editor-naskah">
        <div className="desk-panel-head">
          <h2 id="editor-naskah">Article</h2>
          <button type="button" className="text-button" disabled={locked} aria-pressed={preview} onClick={() => setPreview(!preview)}>
            {preview ? 'Edit' : 'Preview'}
          </button>
        </div>
        {article.checks.length > 0 && <aside className="review-box" aria-label="Verification notes">
          <strong>AI verification notes</strong>
          <ul>{article.checks.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </aside>}
        {preview ? <div className="desk-preview">
          <span className="eyebrow">{channels.find(([id]) => id === article.category)?.[1]}</span>
          <h3>{article.title || 'Untitled'}</h3><p>{shortArticleSummary(article.summary)}</p>
          {coverURL && <figure className="article-lead-photo">
            <img className="desk-cover" src={coverURL} alt="" />
            {article.coverCaption?.trim() && <figcaption className="article-photo-caption">{article.coverCaption.trim()}</figcaption>}
          </figure>}
          <div className="article-body desk-article-preview"><ArticleBody body={article.body} dateline={article.dateline} /></div>
        </div> : <>
          <label htmlFor="article-title">Title</label>
          <input id="article-title" value={article.title} maxLength={500} disabled={locked} onChange={event => updateArticle('title', event.target.value)} />
          <label htmlFor="article-summary">Summary</label>
          <textarea id="article-summary" rows={2} value={article.summary} maxLength={articleSummaryLimit} disabled={locked}
            aria-describedby="article-summary-hint" onChange={event => updateArticle('summary', event.target.value)} />
          <p className="field-hint" id="article-summary-hint">Summarize the central fact in one sentence, up to {articleSummaryLimit} characters. The editor keeps the first sentence.</p>
          <label className="desk-top-story">
            <input type="checkbox" checked={Boolean(article.showInTopStory)} disabled={locked}
              onChange={event => updateArticle('showInTopStory', event.target.checked)} />
            Show as Top Story
          </label>
          <p className="field-hint">The latest published selection replaces the current top story.</p>
          {reporters && <>
            <label htmlFor="article-author">Reporter</label>
            <select id="article-author" value={article.author ?? ''} disabled={locked}
              onChange={event => updateArticle('author', event.target.value ? Number(event.target.value) : undefined)}>
              <option value="" disabled>{currentByline || 'Current author'}</option>
              {reporters.map(reporter => <option key={reporter.id} value={reporter.id}>{reporter.name}</option>)}
            </select>
          </>}
          <div className="split-fields">
            <div><label htmlFor="article-channel">Category</label>
              <select id="article-channel" value={article.category} disabled={locked} onChange={event => updateArticle('category', event.target.value)}>
                {channels.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select></div>
            <div><label htmlFor="dateline">Dateline</label>
              <input id="dateline" value={article.dateline} maxLength={200} disabled={locked} onChange={event => updateArticle('dateline', event.target.value)} /></div>
          </div>
          <label htmlFor="article-body">Article body</label>
          <VisualArticleEditor id="article-body" value={article.body} disabled={locked}
            onChange={body => updateArticle('body', body)} />
        </>}
        <div className="desk-actions">
          {!published && <button type="button" className={publishAllowed ? 'outline-button' : 'primary-button'}
            disabled={locked} onClick={() => finalize(false)}>Save draft</button>}
          {publishAllowed && <button type="button" className="primary-button" disabled={locked} onClick={() => finalize(true)}>
            {published ? 'Update article' : 'Publish'}
          </button>}
          {record && <Link className="text-button" href="/newsroom">Back to article list</Link>}
        </div>
      </section>
      <div className="newsroom-tools">
        <section className="desk-panel" aria-labelledby="seo-artikel">
          <h2 id="seo-artikel">Tags and SEO</h2>
          <label htmlFor="related-keywords">Keywords / tags</label>
          <input id="related-keywords" value={article.relatedKeywords ?? ''} placeholder="Separate with commas"
            maxLength={320} disabled={locked} onChange={event => updateArticle('relatedKeywords', event.target.value)} />
          <label htmlFor="seo-title">SEO title</label>
          <input id="seo-title" value={article.seoTitle ?? ''} maxLength={120} disabled={locked}
            onChange={event => updateArticle('seoTitle', event.target.value)} />
          <label htmlFor="seo-description">SEO description</label>
          <textarea id="seo-description" rows={3} value={article.seoDescription ?? ''} maxLength={320} disabled={locked}
            onChange={event => updateArticle('seoDescription', event.target.value)} />
          <div className="desk-actions">
            <button type="button" className="outline-button" disabled={locked || !aiConfigured}
              onClick={generateSEO}>Generate tags &amp; SEO with AI</button>
          </div>
        </section>
        <section className="desk-panel" aria-labelledby="foto-utama">
          <h2 id="foto-utama">Cover photo</h2>
          {coverURL && <img className="desk-cover" src={coverURL} alt="Article cover photo" />}
          <label htmlFor="cover-file">Select photo</label>
          <input key={coverURL} id="cover-file" type="file" accept={imageTypes}
            disabled={locked} onChange={event => setFile(event.target.files?.[0])} />
          <label htmlFor="cover-alt">Photo description</label>
          <input id="cover-alt" value={photoAlt} maxLength={250} disabled={locked} onChange={event => setPhotoAlt(event.target.value)} />
          <label htmlFor="cover-caption">Caption displayed below the photo</label>
          <textarea id="cover-caption" rows={2} value={article.coverCaption ?? ''} maxLength={500} disabled={locked}
            onChange={event => updateArticle('coverCaption', event.target.value)} />
          <div className="desk-actions">
            <button type="button" className="outline-button" disabled={locked || !file} onClick={uploadCover}>Upload photo</button>
          </div>
          <label htmlFor="news-video">Video URL</label>
          <input id="news-video" value={video?.kind === 'facebook' && video.linkOnly ? video.source : article.videoURL ?? ''} maxLength={2048} disabled={locked}
            placeholder="https://…" onChange={event => updateArticle('videoURL', event.target.value)} />
          <p className="field-hint">To play video in the article, paste a YouTube link, a direct public Reel link (facebook.com/reel/…), or a video file URL.</p>
          {video?.kind === 'facebook' && <>
            <label htmlFor="reel-playback">Reel playback</label>
            <select id="reel-playback" value={video.linkOnly ? 'facebook' : 'article'} disabled={locked}
              onChange={event => updateArticle('videoURL', facebookReelURL(video, event.target.value === 'facebook'))}>
              <option value="article">Play in article</option>
              <option value="facebook">Open on Facebook</option>
            </select>
          </>}
          {video?.kind === 'youtube' && <>
            <label htmlFor="youtube-description">YouTube video description</label>
            <textarea id="youtube-description" rows={3} value={videoDescription} disabled={locked} maxLength={10000}
              placeholder="Paste a description or leave it blank to fetch it from YouTube."
              onChange={event => setVideoDescription(event.target.value)} />
            <div className="desk-actions">
              <button type="button" className="outline-button" disabled={locked || !aiConfigured} onClick={generateVideo}>Draft from YouTube description</button>
            </div>
          </>}
        </section>
        <details className="desk-panel desk-ai" open={suggestion ? true : undefined}>
          <summary>AI assistant</summary>
          <label htmlFor="source">Source text</label>
          <textarea id="source" rows={7} value={source} maxLength={22000} disabled={locked}
            placeholder="Paste reporting notes or an initial draft." onChange={event => setSource(event.target.value)} />
          <label htmlFor="source-channel">Category for AI</label>
          <select id="source-channel" value={sourceChannel} disabled={locked} onChange={event => setSourceChannel(event.target.value)}>
            <option value="">Select automatically</option>
            {channels.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          {!aiConfigured && <p className="field-hint">AI is not configured on this server.</p>}
          <div className="desk-actions">
            <button type="button" className="outline-button" disabled={locked || !aiConfigured || source.trim().length < 60}
              onClick={() => generate(false)}>Rewrite article</button>
            {publishAllowed && !record && <button type="button" className="outline-button"
              disabled={locked || !aiConfigured || source.trim().length < 60} onClick={() => generate(true)}>Rewrite &amp; publish</button>}
          </div>
        </details>
      </div>
    </div>
  </>
}
