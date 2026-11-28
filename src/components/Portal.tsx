import Link from 'next/link'
import type { ReactNode } from 'react'
import { formatDate, type Channel } from '@/news'
import type { Post } from '@/payload-types'
import { NewsletterForm } from './NewsletterForm'
import { adsensePublisher, categoryNames, mediaImage, mediaRendition, portalCategories, portalSettings, publicPages, showLegacyMgidSidebar } from '@/server/portal'
import { webURL } from '@/portal.config'
import { AdSlot } from './AdSlot'
import { ExternalNewsImage } from './ExternalNewsImage'
import { defaultNewsImage } from '@/default-image'
import { marketTickerURL, mgidScriptURL, mgidSidebarWidget } from '@/legacy-integrations'
import { MgidWidget } from './MgidSidebar'
import { PopularTopics } from './PopularTopics'
import { StickySidebar } from './StickySidebar'
import { publishedPosts } from '@/server/posts'
import { youtubeThumbnail } from '@/news-video'
import { editorialPageSlug, pagePath } from '@/page-path'

export async function Wordmark() {
  const settings = await portalSettings()
  const logo = mediaImage(settings.logo)
  return <img className={logo ? 'wordmark' : 'wordmark wordmark-default'} src={logo?.url || '/arkus-logo.png'} alt={settings.siteName || 'ARKUS News CMS'}
    width={logo?.width || 253} height={logo?.height || 72} />
}

export async function Portal({ children, currentChannel, currentPage, currentArticleSlug, searchQuery = '', layout = 'channel' }: {
  children: ReactNode
  currentChannel?: Channel | 'home'
  currentPage?: string
  currentArticleSlug?: string
  searchQuery?: string
  layout?: 'home' | 'article' | 'channel' | 'page'
}) {
  const [settings, categories, pages, publisher] = await Promise.all([
    portalSettings(), portalCategories(), publicPages(), adsensePublisher(),
  ])
  const name = settings.siteName || 'ARKUS News CMS'
  const showSidebar = settings[`${layout}Sidebar`] !== false
  const [opinions, showMgid] = await Promise.all([
    showSidebar ? publishedPosts(4, { category: 'opinion', excludeSlug: currentArticleSlug }) : [],
    showSidebar && settings.adsEnabled && settings.mgidEnabled && mgidScriptURL && mgidSidebarWidget ? showLegacyMgidSidebar() : false,
  ])
  return <>
    {settings.adsEnabled && publisher && <script async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${publisher}`} crossOrigin="anonymous" />}
    <a className="skip-link" href="#konten">Skip to content</a>
    <header className="masthead">
      <div className="wrap masthead-inner">
        <Link className="masthead-brand" href="/" aria-label={`${name}, home`}><Wordmark /></Link>
        <nav aria-label="Category" className="channel-nav">
          <Link href="/" aria-current={currentChannel === 'home' ? 'page' : undefined}>Home</Link>
          {categories.filter(category => category.showInNav).map(({ slug, name }) => <Link key={slug} href={`/category/${slug}`}
            aria-current={currentChannel === slug ? 'location' : undefined}>{name}</Link>)}
          {pages.filter(page => page.showInNav).map(page => <Link key={page.id} href={pagePath(page.slug)}
            aria-current={currentPage === page.slug ? 'page' : undefined}>{page.title}</Link>)}
        </nav>
        <form className="masthead-search" role="search" aria-label="Search news" action="/search" method="get">
          <input name="q" type="search" required maxLength={120} defaultValue={searchQuery} aria-label="News keyword" placeholder="Search news" />
          <button type="submit" aria-label="Search"><span className="search-icon" aria-hidden="true" /></button>
        </form>
      </div>
    </header>
    {settings.showMarketTicker !== false && marketTickerURL && <div className="market-ticker">
      <iframe src={marketTickerURL} title="Latest market prices" loading="lazy" />
    </div>}
    {layout === 'home' && <AdSlot position="home-top" className="wrap" />}
    <main className={showSidebar ? 'wrap main-content portal-layout' : 'wrap main-content'} id="konten">
      <div className="portal-content">{children}</div>
      {showSidebar && <StickySidebar>
        <AdSlot position="sidebar-top" />
        <div className="section-rule"><h2 id="opini-sidebar"><Link href="/category/opinion">Opinion</Link></h2></div>
        {opinions.length > 0 ? opinions.map(post => <NewsCard key={post.id} post={post} layout="row" />)
          : <p className="sidebar-empty">No opinion pieces yet.</p>}
        <PopularTopics period="week" />
        <AdSlot position="sidebar" />
        {showMgid && mgidScriptURL && mgidSidebarWidget && <aside className="mgid-sidebar" aria-label="MGID advertisement">
          <MgidWidget widgetId={mgidSidebarWidget} scriptURL={mgidScriptURL} />
        </aside>}
      </StickySidebar>}
    </main>
    <footer className="portal-footer" id="footer">
      <div className="wrap footer-widgets">
        <section className="footer-about" aria-label="About the publication">
          <Link className="footer-brand" href="/" aria-label={`${name}, home`}><Wordmark /></Link>
          <p>{settings.footerDescription || 'Latest reporting, analysis, and opinion from our newsroom.'}</p>
        </section>
        <PopularTopics period="all" />
        {settings.showNewsletter !== false && <section className="footer-follow" aria-label="Newsletter">
          <NewsletterForm />
        </section>}
      </div>
      <div className="footer-bottom">
        <div className="wrap">
          <small>© {new Date().getUTCFullYear()} {name}</small>
          <nav aria-label="Publication information">
            {pages.some(page => page.slug === editorialPageSlug && page.showInFooter) && <Link href={pagePath(editorialPageSlug)}>Contact</Link>}
            {pages.filter(page => page.showInFooter && page.slug !== editorialPageSlug)
              .map(page => <Link key={page.id} href={pagePath(page.slug)}>{page.title}</Link>)}
            {settings.footerLinks?.filter(link => webURL(link.url)).map(link => <a key={link.id} href={link.url}>{link.label}</a>)}
          </nav>
        </div>
      </div>
    </footer>
  </>
}

export function NewsImage({ post, lead = false, caption }: { post: Pick<Post, 'cover' | 'image' | 'videoURL'>; lead?: boolean; caption?: string }) {
  const uploaded = mediaImage(post.cover)
  const rendition = mediaRendition(uploaded, lead ? 'article' : 'thumbnail')
  const thumbnail = uploaded?.sizes?.thumbnail
  const srcSet = lead && rendition?.url && rendition.width && thumbnail?.url && thumbnail.width && thumbnail.width < rendition.width
    ? `${thumbnail.url} ${thumbnail.width}w, ${rendition.url} ${rendition.width}w` : undefined
  const original = rendition?.url || post.image
  const image = original && webURL(original) ? original : youtubeThumbnail(post.videoURL) || defaultNewsImage
  const Image = /^https?:\/\//i.test(image) ? ExternalNewsImage : 'img'
  const photo = <Image key={image} className="news-image" src={image} srcSet={srcSet} sizes={srcSet ? '(max-width: 790px) 100vw, 740px' : undefined}
    alt={uploaded?.alt || ''} width={rendition?.width || 800} height={rendition?.height || 480}
    loading={lead ? 'eager' : 'lazy'} fetchPriority={lead ? 'high' : 'auto'} decoding="async" />
  return lead && caption && image !== defaultNewsImage ? <figure className="article-lead-photo">
    {photo}
    <figcaption className="article-photo-caption">{caption}</figcaption>
  </figure> : photo
}

export async function NewsCard({ post, layout = 'card' }: {
  post: Pick<Post, 'slug' | 'category' | 'title' | 'publishedAt' | 'cover' | 'image' | 'videoURL'>
  layout?: 'card' | 'row'
}) {
  const labels = await categoryNames()
  return <article className={layout === 'row' ? 'news-card news-row' : 'news-card'}>
    <Link href={`/${post.slug}`} className="story-link">
      <NewsImage post={post} />
      <div>
        <span className="eyebrow">{labels[post.category] || post.category}</span>
        <h3>{post.title}</h3>
        {post.publishedAt && <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>}
      </div>
    </Link>
  </article>
}
