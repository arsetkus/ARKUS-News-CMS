'use client'

import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'
import type { Editor, TinyMCE } from 'tinymce'
import { articleBodyLimit } from '@/article-body'
import { articleEditorHTML, richArticleValue } from '@/article-rich-text'
import { imageTypes, uploadPhoto } from './photo-upload'

const assets = '/editor/tinymce'

export function VisualArticleEditor({ id, value, onChange, disabled }: {
  id: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const textarea = useRef<HTMLTextAreaElement>(null)
  const editor = useRef<Editor | null>(null)
  const lastValue = useRef(value)
  const current = useRef({ value, onChange, disabled })
  const [loaded, setLoaded] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  current.current = { value, onChange, disabled }

  useEffect(() => {
    if (!loaded || !textarea.current) return
    const tiny = (window as Window & { tinymce?: TinyMCE }).tinymce
    if (!tiny) {
      setStatus('failed')
      return
    }
    let disposed = false
    let instance: Editor | undefined
    void tiny.init({
      target: textarea.current,
      base_url: assets,
      suffix: '.min',
      license_key: process.env.NEXT_PUBLIC_TINYMCE_LICENSE_KEY || 'gpl',
      height: 500,
      min_height: 320,
      menubar: 'edit view insert format table',
      plugins: 'advlist autolink lists link image code preview searchreplace visualblocks fullscreen table',
      toolbar: 'fullscreen preview code | undo redo | blocks | bold italic underline strikethrough | alignleft aligncenter alignright alignjustify | bullist numlist | forecolor backcolor removeformat | image link table',
      toolbar_mode: 'sliding',
      mobile: { menubar: false, toolbar_mode: 'scrolling' },
      block_formats: 'Paragraph=p; Heading=h2; Subheading=h3; Quote=blockquote',
      content_style: 'body { font: 17px/1.65 system-ui, sans-serif; margin: 16px; } img { max-width: 100%; height: auto; } figcaption { font-size: .85em; color: #555; }',
      relative_urls: false,
      remove_script_host: true,
      convert_unsafe_embeds: true,
      browser_spellcheck: true,
      branding: false,
      paste_data_images: false,
      block_unsupported_drop: true,
      image_caption: true,
      image_title: false,
      image_advtab: false,
      file_picker_types: 'image',
      file_picker_callback: (choose) => {
        const picker = document.createElement('input')
        picker.type = 'file'
        picker.accept = imageTypes
        picker.addEventListener('change', async () => {
          const file = picker.files?.[0]
          if (!file) return
          try {
            const photo = await uploadPhoto(file, file.name.slice(0, 250))
            const url = new URL(photo.sizes?.article?.url || photo.url, window.location.origin)
            if (url.origin !== window.location.origin) throw new Error('Select an image from the ARKUS media library.')
            if (!disposed) choose(url.pathname)
          } catch (error) {
            if (!disposed) instance?.notificationManager.open({
              type: 'error', text: error instanceof Error ? error.message : 'Photo upload failed.',
            })
          }
        }, { once: true })
        picker.click()
      },
      setup(edit) {
        instance = edit
        editor.current = edit
        edit.on('init', () => {
          if (disposed) return
          lastValue.current = current.current.value
          edit.setContent(articleEditorHTML(lastValue.current))
          edit.mode.set(current.current.disabled ? 'readonly' : 'design')
          setStatus('ready')
        })
        edit.on('input change undo redo', () => {
          if (disposed) return
          const body = richArticleValue(edit.getContent())
          if (body !== lastValue.current) {
            lastValue.current = body
            current.current.onChange(body)
          }
        })
      },
    }).then(editors => {
      if (!disposed && !editors.length) setStatus('failed')
    }).catch(() => {
      if (!disposed) setStatus('failed')
    })

    return () => {
      disposed = true
      if (editor.current === instance) editor.current = null
      instance?.remove()
    }
  }, [loaded])

  useEffect(() => {
    const edit = editor.current
    if (status !== 'ready' || !edit) return
    const mode = disabled ? 'readonly' : 'design'
    if (edit.mode.get() !== mode) edit.mode.set(mode)
    if (value !== lastValue.current) {
      lastValue.current = value
      edit.setContent(articleEditorHTML(value))
      edit.undoManager.clear()
    }
  }, [disabled, status, value])

  return <>
    <Script id="arkus-tinymce" src={assets + '/tinymce.min.js'} onReady={() => setLoaded(true)} onError={() => setStatus('failed')} />
    {status === 'loading' && <p role="status">Loading editor…</p>}
    {status === 'failed' && <p role="alert">The visual editor failed to load. You can still edit the text.</p>}
    <textarea id={id} ref={textarea} rows={status === 'loading' ? 4 : 14}
      value={value} maxLength={articleBodyLimit} disabled={disabled}
      onChange={event => { if (status !== 'ready') onChange(event.target.value) }} />
  </>
}
