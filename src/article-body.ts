export const articleBodyLimit = 100_000

type ArticleBlock =
  | { type: 'paragraph' | 'heading'; text: string }
  | { type: 'image'; alt: string; src: string }

const imageBlock = /^!\[((?:\\.|[^\]\\])*)\]\(((?:\/api\/media\/file|\/arsip)\/[\w.%~+-]+\.(?:webp|jpe?g|png|gif|avif))\)$/i

export function photoCaption(description?: string | null) {
  const text = description?.trim()
  return text && !/^\S+\.(?:webp|jpe?g|png|gif|avif)$/i.test(text) ? text : ''
}

export function leadPhotoCaption(caption: string | null | undefined, alt: string | undefined, title: string) {
  return caption?.trim() ?? (alt?.trim() === title.trim() ? '' : photoCaption(alt))
}

export function articleBlocks(body: string): ArticleBlock[] {
  return body.trim().split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).filter(Boolean).map(block => {
    const heading = /^###\s+([^\r\n]+)$/.exec(block.trim())
    if (heading) return { type: 'heading', text: heading[1] }
    const image = imageBlock.exec(block.trim())
    if (image) return { type: 'image', alt: image[1].replace(/\\([\\\[\]])/g, '$1'), src: image[2] }
    return { type: 'paragraph', text: block }
  })
}

