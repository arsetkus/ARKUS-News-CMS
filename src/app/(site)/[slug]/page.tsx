import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { formatDate } from '@/news'
import { shortArticleSummary } from '@/article-summary'
import { ArticleShare } from '@/components/ArticleShare'
import { NewsCard, NewsImage, Portal } from '@/components/Portal'
import { publishedPosts, relatedPosts } from '@/server/posts'
import { categoryNames, mediaImage, mediaRendition, portalSettings } from '@/server/portal'
import { newsStructuredData, pageMetadata } from '@/server/seo'
import { AdSlot } from '@/components/AdSlot'
import { ArticleBody } from '@/components/ArticleBody'
import { PostView } from '@/components/PostView'
import { leadPhotoCaption } from '@/article-body'
import { newsVideo } from '@/news-video'
import { EmbeddedVideo } from '@/components/EmbeddedVideo'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const [post] = await publishedPosts(1, { slug })
  return post ? pageMetadata({ title: post.title, description: shortArticleSummary(post.summary), path: `/${post.slug}`, seo: post.seo,
    image: mediaRendition(post.cover, 'article')?.url || post.image, post }) : { title: 'Page not found' }
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const [[post], requestHeaders, labels, settings] = await Promise.all([
    publishedPosts(1, { slug }),
    headers(),
    categoryNames(),
    portalSettings(),
  ])
  if (!post) notFound()
  const related = await relatedPosts(post)
  const video = newsVideo(post.videoURL)
  const embedded = video && (video.kind === 'youtube' || (video.kind === 'facebook' && !video.linkOnly)) ? video : undefined

  const protocol = requestHeaders.get('x-forwarded-proto') === 'https' ? 'https' : 'http'
  const origin = process.env.ARKUS_ORIGIN ?? `${protocol}://${requestHeaders.get('host') ?? '127.0.0.1:34128'}`
  const shareUrl = new URL(`/${encodeURIComponent(post.slug)}`, origin).href
  const category = labels[post.category] || post.category
  const jsonLd = JSON.stringify(newsStructuredData(post, settings.siteName || 'ARKUS News CMS', category, mediaImage(settings.logo)?.url)).replace(/</g, '\\u003c')
  return <Portal currentChannel={post.category} currentArticleSlug={post.slug} layout="article">
    <PostView id={post.id} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
    <article className="article">
      <header>
        <Link className="eyebrow" href={`/category/${post.category}`}>{category}</Link>
        <h1 className="article-title" title={post.title}>{post.title}</h1>
        <p className="standfirst">{shortArticleSummary(post.summary)}</p>
        <div className="article-byline">
          <strong>{post.byline || 'ARKUS Newsroom'}</strong>
          {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
        </div>
      </header>
      {(!video || video.kind === 'external') && <NewsImage post={post} lead caption={leadPhotoCaption(post.coverCaption, mediaImage(post.cover)?.alt, post.title)} />}
      {video && <figure className="article-video" id="video-berita">
        {video.kind === 'file' ? <video src={video.source} poster={mediaRendition(post.cover, 'article')?.url ?? undefined}
          controls playsInline preload="none" aria-label={post.title} />
          : embedded ? <EmbeddedVideo title={post.title} {...embedded}
              thumbnail={embedded.kind === 'youtube' ? embedded.thumbnail : mediaRendition(post.cover, 'article')?.url ?? undefined} />
            : video.kind === 'facebook'
              ? <a className="outline-button" href={video.source} target="_blank" rel="noopener noreferrer">Open Reel on Facebook</a>
              : <a className="outline-button" href={video.source}>Watch the news video</a>}
      </figure>}
      <div className="article-body">
        <ArticleBody body={post.body} dateline={post.dateline} inlineAds={{
          first: <AdSlot position="article-inline" />,
          middle: <AdSlot position="article-inline-middle" />,
          lower: <AdSlot position="article-inline-lower" />,
        }} />
      </div>
      <AdSlot position="article-bottom" className="article-bottom-ad" />
      {settings.articleShare !== false && <ArticleShare title={post.title} url={shareUrl} />}
      {related.length > 0 && <section className="article-related" aria-labelledby="berita-terkait">
        <div className="section-rule"><h2 id="berita-terkait">Related Articles</h2></div>
        <div className="story-grid">{related.map(item => <NewsCard key={item.id} post={item} />)}</div>
      </section>}
    </article>
  </Portal>
}
