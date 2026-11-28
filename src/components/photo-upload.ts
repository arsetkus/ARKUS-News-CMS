export const imageTypes = 'image/jpeg,image/png,image/webp,image/gif,image/avif'

type PhotoUpload = { id: number; url: string; sizes?: { article?: { url?: string }; thumbnail?: { url?: string } } }

export async function uploadPhoto(file: File, alt: string) {
  const form = new FormData()
  form.append('file', file)
  form.append('_payload', JSON.stringify({ alt }))
  const response = await fetch('/api/media', { method: 'POST', body: form })
  if (!response.ok) throw new Error('Photo upload failed. Check the file format and size.')
  return ((await response.json()) as { doc: PhotoUpload }).doc
}
