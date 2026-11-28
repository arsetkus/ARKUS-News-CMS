import { createPrivateKey, randomBytes, sign } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const origin = new URL(process.env.ARKUS_ORIGIN)
const feed = process.env.ARKUS_RADAR_FEED
if (!feed) throw new Error('Set ARKUS_RADAR_FEED to a ranked JSON file or an HTTPS feed URL.')
const key = createPrivateKey(await readFile(process.env.ARKUS_RADAR_PRIVATE_KEY || 'data/radar-bridge-private.pem'))
const endpoint = new URL('/api/radar-bridge', origin)

async function send(data) {
  const body = JSON.stringify(data)
  const timestamp = String(Date.now())
  const nonce = randomBytes(16).toString('hex')
  const signature = sign(null, Buffer.from(`${timestamp}\n${nonce}\n${body}`), key).toString('base64')
  const response = await fetch(endpoint, {
    method: 'POST', body, redirect: 'error',
    headers: {
      'Content-Type': 'application/json', 'X-Radar-Time': timestamp,
      'X-Radar-Nonce': nonce, 'X-Radar-Signature': signature,
    },
    signal: AbortSignal.timeout(data.action === 'draft' ? 80_000 : 15_000),
  })
  if (!response.ok) throw new Error(`News Radar returned HTTP ${response.status} for ${data.action}.`)
  return response.json()
}

async function loadFeed() {
  if (URL.canParse(feed)) {
    const url = new URL(feed)
    if (url.protocol === 'https:' && !url.username && !url.password) {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) })
      if (!response.ok) throw new Error(`The topic feed returned HTTP ${response.status}.`)
      return response.json()
    }
    if (url.protocol !== 'file:') throw new Error('The topic feed must use HTTPS or a local file.')
    return JSON.parse(await readFile(url, 'utf8'))
  }
  return JSON.parse(await readFile(feed, 'utf8'))
}

const { job } = await send({ action: 'poll' })
if (job) {
  const identity = { id: job.id, lease: job.lease }
  try {
    const topics = await loadFeed()
    if (!Array.isArray(topics)) throw new Error('The topic feed must return a JSON array.')
    const items = topics.sort((a, b) => b.score - a.score || a.id - b.id).slice(0, 40)
    await send({ action: 'finish', ...identity, items })
    console.log(`${job.kind}: submitted ${items.length} ranked topics`)
  } catch (error) {
    await send({ action: 'fail', ...identity }).catch(() => {})
    throw error
  }
}
for (let i = 0; i < 3; i++) {
  if (!(await send({ action: 'draft' })).processed) break
}
