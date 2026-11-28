import { notFound } from 'next/navigation'
import { ArticleBody } from '@/components/ArticleBody'
import { Portal } from '@/components/Portal'
import { mediaImage, mediaRendition, publicPage } from '@/server/portal'
import { pageMetadata } from '@/server/seo'
import { isRichArticle, richArticleBlocks } from '@/article-rich-text'
import { pagePath } from '@/page-path'

export async function publishedPageMetadata(slug: string) {
  const page = await publicPage(slug)
  if (!page) notFound()
  return pageMetadata({
    title: page.title, description: richArticleBlocks(page.body).find(block => block.paragraph)?.text.slice(0, 160),
    path: pagePath(slug), seo: page.seo, image: mediaImage(page.image)?.url,
  })
}

export async function PublishedPage({ slug }: { slug: string }) {
  const page = await publicPage(slug)
  if (!page) notFound()
  const image = mediaImage(page.image)
  const rendition = mediaRendition(image, 'article')
  return <Portal currentPage={slug} layout="page">
    <article className="article">
      <header className="section-rule"><h1>{page.title}</h1></header>
      {rendition?.url && <img className="news-image" src={rendition.url} alt={image?.alt || ''} width={rendition.width ?? undefined} height={rendition.height ?? undefined} />}
      <div className="article-body">
        {isRichArticle(page.body) ? <ArticleBody body={page.body} />
          : page.body.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
      </div>
    </article>
  </Portal>
}
