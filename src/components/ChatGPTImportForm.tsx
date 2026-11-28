'use client'

import { Button } from '@payloadcms/ui'
import { useState, type FormEvent } from 'react'
import styles from './ChatGPTImportForm.module.css'

type Result = { editorPath: string; outcome: 'created' | 'updated' | 'unchanged' }

export function ChatGPTImportForm() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setResult(undefined)
    try {
      const response = await fetch('/api/chatgpt-import', { method: 'POST', body: data })
      const reply = await response.json()
      if (!response.ok) {
        setError(`${reply.error ?? 'Import failed.'}${reply.requestId ? ` ID permintaan ${reply.requestId}.` : ''}`)
        return
      }
      setResult(reply)
    } catch {
      setError('The import response did not arrive. You can resend the same package.')
    } finally {
      setBusy(false)
    }
  }

  const success = result && { created: 'Draft created.', updated: 'Draft updated.', unchanged: 'The draft already exists.' }[result.outcome]
  return <>
    <p>Upload the finished ChatGPT article and illustration, then review the draft in Articles.</p>
    <form className={styles.form} onSubmit={submit} aria-busy={busy}>
      <label htmlFor="chatgpt-article">Article JSON package</label>
      <input id="chatgpt-article" name="article" type="file" accept=".json,application/json" aria-describedby="article-limit" required disabled={busy} />
      <span id="article-limit">Up to 512 KiB.</span>
      <label htmlFor="chatgpt-illustration">Illustration file</label>
      <input id="chatgpt-illustration" name="illustration" type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif" aria-describedby="image-limit" required disabled={busy} />
      <span id="image-limit">Static image up to 8 MiB and 20 megapixels.</span>
      <Button type="submit" disabled={busy}>{busy ? 'Importing draft…' : 'Import as draft'}</Button>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <p role="status">{success} <a href={result.editorPath}>Open draft in Articles</a></p>}
  </>
}
