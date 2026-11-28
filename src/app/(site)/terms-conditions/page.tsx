import { PublishedPage, publishedPageMetadata } from '@/components/PublishedPage'
import { termsPageSlug } from '@/page-path'

export const dynamic = 'force-dynamic'

export function generateMetadata() {
  return publishedPageMetadata(termsPageSlug)
}

export default function TermsPage() {
  return <PublishedPage slug={termsPageSlug} />
}
