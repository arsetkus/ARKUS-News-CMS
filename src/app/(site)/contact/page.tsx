import { notFound } from 'next/navigation'
import { ArticleBody } from '@/components/ArticleBody'
import { ContactForm } from '@/components/ContactForm'
import { Portal } from '@/components/Portal'
import { richArticleBlocks } from '@/article-rich-text'
import { editorialPageSlug, pagePath } from '@/page-path'
import { mediaImage, mediaRendition, publicPage } from '@/server/portal'
import { pageMetadata } from '@/server/seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  const page = await publicPage(editorialPageSlug)
  if (!page) notFound()
  return pageMetadata({ title: page.title, description: richArticleBlocks(page.body).find(block => block.paragraph)?.text.slice(0, 160),
    path: pagePath(page.slug), seo: page.seo, image: mediaImage(page.image)?.url })
}

export default async function ContactPage() {
  const page = await publicPage(editorialPageSlug)
  if (!page) notFound()
  const image = mediaImage(page.image)
  const rendition = mediaRendition(image, 'article')
  return <Portal currentPage={page.slug} layout="page">
    <article className="editorial-page">
      <header className="section-rule"><h1>{page.title}</h1></header>
      {rendition?.url && <img className="news-image" src={rendition.url} alt={image?.alt || ''} width={rendition.width ?? undefined} height={rendition.height ?? undefined} />}
      <div className="editorial-copy"><ArticleBody body={page.body} /></div>
      <section aria-labelledby="kontak-redaksi">
        <h2 id="kontak-redaksi">Contact the newsroom</h2>
        <ContactForm />
      </section>
    </article>
  </Portal>
}
