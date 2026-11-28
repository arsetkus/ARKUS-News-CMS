import { Fragment, type ReactNode } from 'react'
import { escapeArticleHTML, richArticleBlocks } from '@/article-rich-text'

export function ArticleBody({ body, dateline, inlineAds }: {
  body: string
  dateline?: string | null
  inlineAds?: { first: ReactNode; middle: ReactNode; lower: ReactNode }
}) {
  const blocks = richArticleBlocks(body)
  const words = blocks.flatMap(block => block.paragraph && block.text ? [block.text.split(/\s+/).length] : [])
  const count = words.length
  const totalWords = words.reduce((total, length) => total + length, 0)
  const placements = new Map<number, ReactNode>()
  if (inlineAds && count >= 4) {
    placements.set(Math.min(3, Math.floor(count / 2)), inlineAds.first)
    if (count >= 12 && totalWords >= 500 && words.slice(8).reduce((sum, length) => sum + length, 0) >= 120) {
      placements.set(8, inlineAds.middle)
    }
    if (count >= 18 && totalWords >= 900 && words.slice(14).reduce((sum, length) => sum + length, 0) >= 120) {
      placements.set(14, inlineAds.lower)
    }
  }
  let paragraph = 0
  return blocks.map((block, index) => {
    const countable = block.paragraph && Boolean(block.text)
    if (countable) paragraph += 1
    const datelinePrefix = countable && paragraph === 1 && dateline
      ? '<strong>ARKUS, ' + escapeArticleHTML(dateline.toUpperCase()) + ' — </strong>' : ''
    const html = datelinePrefix ? block.html.replace(/^<p[^>]*>/, opening => opening + datelinePrefix) : block.html
    return <Fragment key={index}>
      <div className="article-rich-block" dangerouslySetInnerHTML={{ __html: html }} />
      {countable && placements.get(paragraph)}
    </Fragment>
  })
}
