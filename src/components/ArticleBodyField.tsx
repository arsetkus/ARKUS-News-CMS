'use client'

import { FieldLabel, useField } from '@payloadcms/ui'
import type { TextareaFieldClientComponent } from 'payload'
import { VisualArticleEditor } from './VisualArticleEditor'

export const ArticleBodyField: TextareaFieldClientComponent = ({ field, path, readOnly }) => {
  const { value, setValue, showError, errorMessage } = useField<string>({ path })
  const id = 'field-' + path
  return <div className="field-type textarea">
    <FieldLabel htmlFor={id} label={field.label} required={field.required} />
    <VisualArticleEditor id={id} value={value ?? ''} onChange={setValue} disabled={readOnly} />
    {showError && <p role="alert">{errorMessage}</p>}
  </div>
}
