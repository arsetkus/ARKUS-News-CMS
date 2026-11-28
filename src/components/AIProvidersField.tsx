'use client'

import { useEffect, useState } from 'react'
import { aiFormats, endpointExamples, type AIProviderInput, type AIProviderPublic } from '@/ai-settings'
import styles from './AIProvidersField.module.css'

type ProviderRow = AIProviderInput & { hasKey: boolean }
type Settings = { revision: number; providers: AIProviderPublic[] }

function emptyProvider(): ProviderRow {
  return {
    id: crypto.randomUUID(), name: '', format: 'chat', endpoint: '', model: '',
    enabled: true, jsonMode: true, tokenField: 'max_tokens', apiKey: '', clearKey: false, hasKey: false,
  }
}

export function AIProvidersField() {
  const [rows, setRows] = useState<ProviderRow[]>([])
  const [revision, setRevision] = useState<number>()
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  function load(settings: Settings) {
    setRows(settings.providers.map(provider => ({ ...provider, apiKey: '', clearKey: false })))
    setRevision(settings.revision)
  }

  useEffect(() => {
    const request = new AbortController()
    fetch('/api/ai-settings', { signal: request.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('AI settings could not be loaded.')
        load(await response.json() as Settings)
      })
      .catch(() => { if (!request.signal.aborted) setNotice('AI settings could not be loaded. Reload the page to try again.') })
    return () => request.abort()
  }, [])

  function update(index: number, patch: Partial<ProviderRow>) {
    setRows(current => current.map((row, i) => i === index ? { ...row, ...patch } : row))
    setNotice('')
  }

  function moveUp(index: number) {
    setRows(current => {
      const next = [...current]
      const [row] = next.splice(index, 1)
      next.splice(index - 1, 0, row)
      return next
    })
    setNotice('')
  }

  async function save() {
    setSaving(true)
    setNotice('')
    try {
      const response = await fetch('/api/ai-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, providers: rows.map(({ hasKey: _hasKey, ...row }) => row) }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'AI settings could not be saved.')
      load(result as Settings)
      setNotice('AI settings saved.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'AI settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return <div className={styles.settings}>
    <p>Enabled providers are tried from top to bottom. Enter the full HTTPS endpoint and the model ID from your provider.</p>
    {revision === 0 && <p className={styles.hint}>Saving this form makes it the source of AI settings for the newsroom.</p>}
    {rows.map((row, index) => <fieldset className={styles.provider} key={row.id} disabled={saving}>
      <legend>{row.name.trim() || `Provider ${index + 1}`}</legend>
      <div className={styles.grid}>
        <label>Provider name<input required value={row.name} maxLength={80}
          onChange={event => update(index, { name: event.target.value })} /></label>
        <label>API format<select value={row.format} onChange={event => update(index, { format: event.target.value as ProviderRow['format'] })}>
          {aiFormats.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>Endpoint URL<input type="url" required value={row.endpoint} maxLength={500}
          placeholder={endpointExamples[row.format]} onChange={event => update(index, { endpoint: event.target.value })} />
          <span className={styles.hint}>Example <code>{endpointExamples[row.format]}</code></span>
        </label>
        <label>Model ID<input required value={row.model} maxLength={160}
          onChange={event => update(index, { model: event.target.value })} /></label>
        <label>API key<input type="password" value={row.apiKey} autoComplete="new-password" maxLength={4096}
          disabled={row.clearKey} placeholder={row.hasKey ? 'Saved. Leave blank to keep it.' : 'Enter the key if the provider requires one.'}
          onChange={event => update(index, { apiKey: event.target.value })} /></label>
        {row.format === 'chat' && <label>Output token parameter<select value={row.tokenField}
          onChange={event => update(index, { tokenField: event.target.value as ProviderRow['tokenField'] })}>
          <option value="max_tokens">max_tokens</option>
          <option value="max_completion_tokens">max_completion_tokens</option>
        </select></label>}
      </div>
      <div className={styles.options}>
        <label><input type="checkbox" checked={row.enabled}
          onChange={event => update(index, { enabled: event.target.checked })} /> Enabled</label>
        {row.format === 'chat' && <label><input type="checkbox" checked={row.jsonMode}
          onChange={event => update(index, { jsonMode: event.target.checked })} /> Request JSON mode</label>}
        {row.hasKey && <label><input type="checkbox" checked={row.clearKey}
          onChange={event => update(index, { clearKey: event.target.checked, apiKey: '' })} /> Clear saved API key</label>}
      </div>
      <div className={styles.actions}>
        {index > 0 && <button type="button" onClick={() => moveUp(index)}>Move up</button>}
        <button type="button" onClick={() => { setRows(current => current.filter((_, i) => i !== index)); setNotice('') }}>Remove provider</button>
      </div>
    </fieldset>)}
    <div className={styles.actions}>
      <button type="button" disabled={revision === undefined || saving || rows.length >= 8}
        onClick={() => { setRows(current => [...current, emptyProvider()]); setNotice('') }}>Add provider</button>
      <button className={styles.save} type="button" disabled={revision === undefined || saving} onClick={save}>
        {saving ? 'Saving…' : 'Save AI settings'}
      </button>
    </div>
    <p role="status" className={styles.hint}>{notice}</p>
  </div>
}
