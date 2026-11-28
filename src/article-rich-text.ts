import { parseFragment, serialize, serializeOuter, type DefaultTreeAdapterTypes } from 'parse5'
import { articleBlocks, photoCaption } from './article-body'

const richPrefix = '<!--arkus:html-->'
const tags = new Set([
  'p', 'br', 'hr', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'span', 'blockquote',
  'ul', 'ol', 'li', 'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'caption', 'sub', 'sup',
])
const ignored = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed', 'noscript', 'xmp', 'plaintext', 'noembed', 'noframes'])
const imagePath = /^\/(?:api\/media\/file|arsip)\/[\w.%~+-]+\.(?:webp|jpe?g|png|gif|avif)$/i

type Child = DefaultTreeAdapterTypes.ChildNode
type Element = DefaultTreeAdapterTypes.Element

export function escapeArticleHTML(text: string) {
  return text.replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!)
}

export function isRichArticle(body: string) {
  return body.startsWith(richPrefix)
}

export function richArticleValue(html: string) {
  return richPrefix + html
}

function linkURL(value = '') {
  const target = value.trim()
  if (!target || /[\u0000-\u001f\\]/.test(target)) return undefined
  if (target.startsWith('#') || /^\/(?!\/)/.test(target) || /^mailto:[^@\s]+@[^@\s]+$/i.test(target)) return target
  try {
    const url = new URL(target)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return target
  } catch {
    return undefined
  }
}

function readableStyle(value = '') {
  return value.split(';').map(rule => {
    const [property, rawValue] = rule.toLowerCase().split(':')
    const key = property.trim()
    const safeValue = rawValue?.trim()
    if (!safeValue) return ''
    if (key === 'text-align' && /^(left|right|center|justify)$/.test(safeValue)) return key + ': ' + safeValue
    if ((key === 'color' || key === 'background-color') &&
      /^(?:#[0-9a-f]{3,8}|rgba?\([0-9.,% ]{1,36}\))$/.test(safeValue)) return key + ': ' + safeValue
    return ''
  }).filter(Boolean).join('; ')
}

function cleanElements(children: Child[], depth = 0): Child[] {
  if (depth >= 64) return []
  return children.flatMap(node => {
    if (node.nodeName === '#text') return [node]
    if (!('tagName' in node) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || ignored.has(node.tagName)) return []
    node.childNodes = cleanElements(node.childNodes, depth + 1)
    for (const child of node.childNodes) child.parentNode = node
    const tag = node.tagName
    if (!tags.has(tag)) return node.childNodes
    const incoming = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
    const attrs: Element['attrs'] = []
    const add = (name: string, value?: string) => {
      if (value) attrs.push({ name, value })
    }
    if (tag === 'img') {
      if (!imagePath.test(incoming.src ?? '')) return []
      add('src', incoming.src)
      attrs.push({ name: 'alt', value: (incoming.alt ?? '').slice(0, 500) })
      add('loading', 'lazy')
      add('decoding', 'async')
    } else if (tag === 'a') {
      const href = linkURL(incoming.href)
      if (!href) return node.childNodes
      add('href', href)
      add('title', incoming.title?.slice(0, 500))
      if (incoming.target === '_blank') {
        add('target', '_blank')
        add('rel', 'noopener noreferrer')
      }
    } else if (tag === 'td' || tag === 'th') {
      for (const name of ['rowspan', 'colspan']) {
        if (/^[1-9]\d?$/.test(incoming[name] ?? '')) add(name, incoming[name])
      }
    }
    if (tag === 'figure') add('class', 'image article-inline-photo')
    if (tag === 'figcaption') add('class', 'article-photo-caption')
    add('style', readableStyle(incoming.style))
    node.attrs = attrs
    return [node]
  })
}

function cleanFragment(html: string) {
  const fragment = parseFragment(html)
  fragment.childNodes = cleanElements(fragment.childNodes)
  for (const child of fragment.childNodes) child.parentNode = fragment
  return fragment
}

function nodeText(node: Child): string {
  if ('value' in node) return node.value
  return 'childNodes' in node ? node.childNodes.map(nodeText).join(' ') : ''
}

export function cleanArticleBody(body: string) {
  return isRichArticle(body) ? richArticleValue(serialize(cleanFragment(body.slice(richPrefix.length)))) : body
}

export function richArticleBlocks(body: string) {
  return cleanFragment(isRichArticle(body) ? body.slice(richPrefix.length) : articleEditorHTML(body)).childNodes.map(node => ({
    html: serializeOuter(node),
    text: nodeText(node).trim(),
    paragraph: 'tagName' in node && node.tagName === 'p',
  }))
}

export function articleHasText(body: string) {
  return isRichArticle(body) ? richArticleBlocks(body).some(block => block.text) : Boolean(body.trim())
}

function formatLegacyText(text: string) {
  return escapeArticleHTML(text).replace(/\*\*([^*\r\n]+)\*\*/g, '<strong>$1</strong>').replace(/\r?\n/g, '<br>')
}

export function articleEditorHTML(body: string) {
  if (isRichArticle(body)) return serialize(cleanFragment(body.slice(richPrefix.length)))
  return articleBlocks(body).map(block => {
    if (block.type === 'image') {
      const caption = photoCaption(block.alt)
      const image = '<img src="' + escapeArticleHTML(block.src) + '" alt="' + (caption ? '' : escapeArticleHTML(block.alt)) + '">'
      return '<figure class="image">' + image + (caption ? '<figcaption>' + escapeArticleHTML(caption) + '</figcaption>' : '') + '</figure>'
    }
    const tag = block.type === 'heading' ? 'h2' : 'p'
    return '<' + tag + '>' + formatLegacyText(block.text) + '</' + tag + '>'
  }).join('')
}
