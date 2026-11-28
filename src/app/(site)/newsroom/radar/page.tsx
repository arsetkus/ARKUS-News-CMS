import { newsroomTimeZone } from '@/server/newsroom-time'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { RadarRefresh } from '@/components/RadarRefresh'
import { newsroomSession } from '@/server/newsroom'
import { radarConnected, radarInbox, type RadarItem } from '@/server/radar'
import { radarDrafts } from '@/server/radar-drafts'

export const dynamic = 'force-dynamic'
const timestamp = new Intl.DateTimeFormat('en-US', { timeZone: newsroomTimeZone, dateStyle: 'long', timeStyle: 'short' })
type Draft = ReturnType<typeof radarDrafts>[number]

function VerificationForm({ batch, topic }: { batch?: string; topic?: number }) {
  return <form className="radar-verification" action="/newsroom/radar/verify" method="post">
    {batch ? <>
      <input type="hidden" name="mode" value="attach" />
      <input type="hidden" name="batch" value={batch} /><input type="hidden" name="topic" value={topic} />
    </> : <>
      <input type="hidden" name="mode" value="new" />
      <label>Topic title<input name="title" minLength={8} maxLength={300} required /></label>
      <label>Region<select name="region"><option value="regional">Regional</option><option value="national">National</option></select></label>
    </>}
    <label>Social media post URL<input name="post" type="url" maxLength={1500} required /></label>
    <label>Account or organization that posted it<input name="author" maxLength={120} required /></label>
    <label>Independent confirmation URL<input name="confirmation" type="url" maxLength={1500} required /></label>
    <label>Confirmed facts<textarea name="fact" rows={3} minLength={40} maxLength={1400} required /></label>
    <label className="radar-check"><input name="checked" type="checkbox" required /> I reviewed the account, the post context, and the independent evidence for these facts.</label>
    <button className="outline-button">Save and generate a draft</button>
  </form>
}

function Topics({ batch, items, drafts, manual }: {
  batch: string; items: RadarItem[]; drafts: Map<string, Draft>; manual: boolean
}) {
  const prepared = items.map(item => ({ item, draft: drafts.get(`${batch}/${item.id}`) }))
  const ready = prepared.filter(row => row.draft?.status === 'ready')
  const held = prepared.filter(row => row.draft?.status !== 'ready')
  return <>
    {ready.length ? <ol className="newsroom-list radar-list">
      {ready.map(({ item, draft }) => <li key={item.id}>
        <div>
          <div className="newsroom-meta">
            <span className="newsroom-status" data-status="draft">{manual ? 'Social media tip' : `Score ${item.score}`}</span>
            <span>{item.region === 'regional' ? 'Regional' : 'National'}</span>
            {draft?.social && <span>Social media verified by the newsroom</span>}
          </div>
          <h3>{draft?.article?.title}</h3>
          <p className="field-hint">{draft?.article?.summary}</p>
        </div>
        <Link className="outline-button" href={`/newsroom/write?radar=${item.id}&batch=${batch}`}>Open article</Link>
      </li>)}
    </ol> : <p>No drafts are ready yet.</p>}
    {held.length > 0 && <details className="radar-review">
      <summary>{held.length} tips under review</summary>
      <ul className="newsroom-list radar-list">
        {held.map(({ item, draft }) => <li key={item.id}><div>
          <h3>{item.title}</h3>
          <p className="field-hint">{draft?.note || (draft ? 'Waiting for AI processing.' : 'Add evidence to process this older submission.')}</p>
          <ul className="radar-sources" aria-label="Sources">
            {item.sources.map(({ url, title }) => <li key={url}><a href={url} target="_blank" rel="noreferrer">{title}</a></li>)}
          </ul>
          <details><summary>Add verified social media evidence</summary><VerificationForm batch={batch} topic={item.id} /></details>
        </div></li>)}
      </ul>
    </details>}
  </>
}

export default async function RadarNewsroom({ searchParams }: { searchParams: Promise<{ verification?: string }> }) {
  const { user } = await newsroomSession()
  if (!user) redirect('/admin/login?redirect=%2Fnewsroom%2Fradar')
  if (user.role !== 'admin') redirect('/newsroom')
  const { verification } = await searchParams
  const connected = radarConnected()
  const jobs = radarInbox()
  const drafts = new Map(radarDrafts().map(draft => [`${draft.batch}/${draft.topic}`, draft]))
  const morning = jobs.find(job => job.kind === 'morning' && job.status === 'complete')
  const scans = jobs.filter(job => job.kind !== 'morning' && job.status === 'complete' && job.items.length).slice(0, 8)
  const latestScan = jobs.find(job => job.kind === 'scan')
  const pending = jobs.some(job => job.status === 'queued' || job.status === 'running') ||
    [...drafts.values()].some(draft => draft.status === 'queued' || draft.status === 'running')
  const scanPending = latestScan?.status === 'queued' || latestScan?.status === 'running'
  return <>
    <RadarRefresh enabled={pending} />
    <div className="desk-heading newsroom-heading">
      <div>
        <Link className="text-button" href="/newsroom">← Newsroom</Link>
        <h1>News Radar</h1>
        <p>Up to 10 ranked topics each morning at 08:00 in the configured newsroom time zone. Drafts appear when enough evidence is available.</p>
      </div>
      <form action="/newsroom/radar/scan" method="post">
        <button className="primary-button" disabled={!connected || scanPending}>Scan for stories</button>
      </form>
    </div>
    <div className="radar-feedback" role="status">
      {verification === 'saved' ? 'Evidence saved. AI processing is queued.' :
        verification === 'invalid' ? 'Check the post URL, confirmation URL, and facts before retrying.' :
        !connected ? 'News Radar is disconnected.' : scanPending ? 'The scan request is being processed.' :
        latestScan?.status === 'failed' ? 'The last scan failed. An administrator can retry it.' :
        latestScan?.status === 'complete' && !latestScan.items.length ? 'The last scan found no new topics.' :
        pending ? 'AI is reviewing sources and preparing drafts.' : ''}
    </div>
    <details className="desk-panel radar-panel">
      <summary>Add a verified social media tip</summary>
      <VerificationForm />
    </details>
    <section className="desk-panel radar-panel">
      <h2>Morning briefing</h2>
      {morning?.done && <p className="field-hint">{timestamp.format(morning.done)} ({newsroomTimeZone})</p>}
      {morning ? <Topics batch={morning.id} items={morning.items} drafts={drafts} manual={false} />
        : <p>No morning briefings yet.</p>}
    </section>
    {scans.map(scan => <section key={scan.id} className="desk-panel radar-panel">
      <h2>{scan.kind === 'social' ? 'Social media tip' : 'Additional scan results'}</h2>
      {scan.done && <p className="field-hint">{timestamp.format(scan.done)} ({newsroomTimeZone})</p>}
      <Topics batch={scan.id} items={scan.items} drafts={drafts} manual={scan.kind === 'social'} />
    </section>)}
  </>
}
