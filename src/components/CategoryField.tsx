'use client'

import { FieldLabel, useField } from '@payloadcms/ui'
import { useEffect, useState } from 'react'
import type { TextFieldClientComponent } from 'payload'
import { channels } from '@/news'

export const CategoryField: TextFieldClientComponent = ({ field, path, readOnly }) => {
  const { value, setValue, showError, errorMessage } = useField<string>({ path })
  const [options, setOptions] = useState(new Map<string, string>(channels))
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function loadOptions() {
      const all = new Map<string, string>(channels)
      for (let page = 1; ; page++) {
        const response = await fetch('/api/categories?limit=100&depth=0&page=' + page, { signal: controller.signal })
        if (!response.ok) throw new Error('Category unavailable')
        const result = await response.json() as { docs: { slug: string; name: string }[]; hasNextPage: boolean }
        for (const category of result.docs) all.set(category.slug, category.name)
        if (!result.hasNextPage) break
      }
      setOptions(all)
    }
    loadOptions().catch(() => { if (!controller.signal.aborted) setLoadFailed(true) })
    return () => controller.abort()
  }, [])

  return <div className="field-type text">
    <FieldLabel htmlFor={'field-' + path} label={field.label} required={field.required} />
    <div className="field-type__wrap">
      <select id={'field-' + path} value={value ?? ''} disabled={readOnly} onChange={event => setValue(event.target.value)} aria-invalid={showError}>
        <option value="">Select a category</option>
        {value && !options.has(value) && <option value={value}>{value}</option>}
        {[...options].map(([slug, label]) => <option key={slug} value={slug}>{label}</option>)}
      </select>
      {showError && <div role="alert">{errorMessage}</div>}
      {loadFailed && <p role="status">Could not load additional categories. Reload to select one.</p>}
    </div>
  </div>
}
