import Link from 'next/link'
import { shortArticleSummary } from '@/article-summary'
import { Fragment } from 'react'
import { NewsCard, NewsImage, Portal } from '@/components/Portal'
import { formatDate } from '@/news'
import { latestVideoPosts, publishedPosts, publishedTopStory } from '@/server/posts'
import { categoryNames, portalSettings } from '@/server/portal'
import { pageMetadata } from '@/server/seo'
import { AdSlot } from '@/components/AdSlot'
import type { Post } from '@/payload-types'

export const dynamic = 'force-dynamic'

const videoCount = 3
const featureCount = 4
const supportingHeadlineCount = 3
const latestBeforeFeatures = 4
const regionalAfter = 16

function HomeChannelGrid({ id, category, label, posts }: { id: string; category: string; label: string; posts: Post[] }) {
  if (!posts.length) return null
  return <section className="home-channel-section" aria-labelledby={id}>
    <div className="section-rule home-channel-heading">
      <h2 id={id}>{label}</h2>
      <Link href={`/category/${category}`}>All articles {label.toLocaleLowerCase('en-US')} <span aria-hidden="true">→</span></Link>
    </div>
    <div className="latest-grid">{posts.map(post => <NewsCard key={post.id} post={post} />)}</div>
  </section>
}

export async function generateMetadata() {
  const settings = await portalSettings()
  return pageMetadata({ title: settings.siteName || 'ARKUS News CMS', path: '/', seo: settings.seo })
}

export default async function Home() {
  const [settings, labels] = await Promise.all([portalSettings(), categoryNames()])
  const latestCount = settings.latestCount ?? 18
  const featureCategory = settings.featureCategory || 'technology'
  const showFeature = settings.showHomeFeature !== false && Boolean(labels[featureCategory])
  const [headline, posts, featurePosts, videoPosts] = await Promise.all([
    publishedTopStory(),
    publishedPosts(latestCount + supportingHeadlineCount + 1),
    showFeature ? publishedPosts(latestCount + supportingHeadlineCount + featureCount + videoCount + 1, { category: featureCategory }) : [],
    latestVideoPosts(videoCount + 1),
  ])
  const otherPosts = posts.filter(post => post.id !== headline?.id)
  const supportingHeadlines = headline ? otherPosts.slice(0, supportingHeadlineCount) : []
  const latest = otherPosts.slice(supportingHeadlines.length, supportingHeadlines.length + latestCount)
  const videos = videoPosts.filter(post => post.id !== headline?.id).slice(0, videoCount)
  const placedIds = new Set([...supportingHeadlines, ...latest, ...videos].map(post => post.id))
  if (headline) placedIds.add(headline.id)
  const categoryStories = featurePosts.filter(post => !placedIds.has(post.id)).slice(0, featureCount)
  const regionalStories = latest.length >= regionalAfter ? await publishedPosts(featureCount, {
    category: 'local', excludeIds: [...placedIds, ...categoryStories.map(post => post.id)],
  }) : []
  const regionalStart = regionalStories.length > 0 ? regionalAfter : latest.length
  const hasMidpageSections = videos.length > 0 || categoryStories.length > 0
  const firstRows = latest.slice(0, hasMidpageSections ? latestBeforeFeatures : regionalStart)
  const middleRows = latest.slice(firstRows.length, regionalStart)
  const lastRows = latest.slice(regionalStart)
  const renderRows = (posts: typeof latest, offset: number) => posts.map((post, index) => {
    const row = offset + index + 1
    return <Fragment key={post.id}>
      <NewsCard post={post} layout="row" />
      {row < latest.length && row === 3 && <AdSlot position="home-list" />}
      {row < latest.length && row === 10 && <AdSlot position="home-list-lower" />}
    </Fragment>
  })

  return <Portal currentChannel="home" layout="home">
    {!headline && !latest.length && !videos.length ? <section className="empty-state"><h1>{settings.siteName || 'ARKUS News CMS'}</h1><p>No articles have been published yet.</p></section> :
      <>
        {headline && <section className="featured" aria-labelledby="berita-utama">
          <div className="featured-layout">
            <div className="featured-main">
              <div className="section-rule"><h1 id="berita-utama">Top Story</h1></div>
              <article className="lead">
                <Link className="story-link" href={`/${headline.slug}`}>
                  <NewsImage post={headline} lead />
                  <div className="lead-copy">
                    <span className="eyebrow">{labels[headline.category] || headline.category}</span>
                    <h2>{headline.title}</h2>
                    <p>{shortArticleSummary(headline.summary)}</p>
                    {headline.publishedAt && <time dateTime={headline.publishedAt}>{formatDate(headline.publishedAt)}</time>}
                  </div>
                </Link>
              </article>
            </div>
            {supportingHeadlines.length > 0 && <section className="featured-headlines" aria-labelledby="more-headlines">
              <div className="section-rule"><h2 id="more-headlines">More Headlines</h2></div>
              {supportingHeadlines.map(post => <NewsCard key={post.id} post={post} layout="row" />)}
            </section>}
          </div>
        </section>}
        <div className="latest">
          {firstRows.length > 0 && <section className="latest-list" aria-labelledby="berita-terbaru">
            <div className="section-rule">{headline ? <h2 id="berita-terbaru">Latest News</h2> : <h1 id="berita-terbaru">Latest News</h1>}</div>
            {renderRows(firstRows, 0)}
          </section>}
          {videos.length > 0 && <section className="home-video-section" aria-labelledby="news-video">
            <div className="section-rule"><h2 id="news-video">News Video</h2></div>
            <div className="home-video-grid">
              {videos.map(post => <article key={post.id} className="news-card">
                <Link className="story-link" href={`/${post.slug}#video-berita`}>
                  <div className="video-card-image">
                    <NewsImage post={post} />
                    <span className="video-play" aria-hidden="true" />
                  </div>
                  <h3>{post.title}</h3>
                </Link>
              </article>)}
            </div>
          </section>}
          <HomeChannelGrid id="rubrik-beranda" category={featureCategory} label={labels[featureCategory]} posts={categoryStories} />
          {middleRows.length > 0 && <section className="latest-list" aria-label="More Latest News">
            {renderRows(middleRows, firstRows.length)}
          </section>}
          <HomeChannelGrid id="rubrik-daerah" category="local" label="Local News" posts={regionalStories} />
          {lastRows.length > 0 && <section className="latest-list" aria-label="Latest News after Local News">
            {renderRows(lastRows, regionalStart)}
          </section>}
        </div>
      </>}
  </Portal>
}
