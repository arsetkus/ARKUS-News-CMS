export const articleSummaryLimit = 160

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' })
const abbreviation = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|no|fig|e\.g|i\.e|u\.s|u\.k)\.(?=\s+\S)/gi

export function shortArticleSummary(value?: string | null) {
  const text = value?.replace(/\s+/g, ' ').trim() ?? ''
  if (!text) return ''

  const protectedText = text.replace(abbreviation, word => word.replaceAll('.', '·'))
  const first = sentences.segment(protectedText)[Symbol.iterator]().next().value?.segment
  const sentence = text.slice(0, first?.length ?? text.length).trimEnd()
  if (sentence.length <= articleSummaryLimit) return sentence

  const available = sentence.slice(0, articleSummaryLimit - 1)
  const boundary = sentence[articleSummaryLimit - 1] === ' ' ? available.length : available.lastIndexOf(' ')
  return (boundary > 0 ? available.slice(0, boundary) : available).trimEnd().replace(/[,;:]$/, '') + '…'
}
