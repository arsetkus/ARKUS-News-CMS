import config from '@payload-config'
import { getPayload } from 'payload'
import { escapeArticleHTML } from '@/article-rich-text'
import { managesNews } from '@/news'
import { readBoundedBody } from '@/server/chatgpt-import'
import { authorizationFlow, clientAuthenticated, connectorSettings, consentFlow, consentToken, exchangeGrant, grantCode } from '@/server/chatgpt-mcp-auth'

const privateHeaders = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
const actor = async (headers: Headers) => (await (await getPayload({ config })).auth({ headers })).user

export async function GET(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const settings = connectorSettings()
  if (!settings || (await params).action !== 'authorize') return new Response(null, { status: 404 })
  const requested = new URL(request.url)
  if (!requested.search) return new Response('Open ARKUS ChatGPT Bridge in ChatGPT and select Connect.', {
    status: 400, headers: privateHeaders,
  })
  const flow = authorizationFlow(requested.searchParams, settings)
  if (!flow) return new Response('Invalid connection request.', { status: 400, headers: privateHeaders })
  const user = await actor(request.headers)
  if (!user) {
    const login = new URL('/admin/login', settings.origin)
    login.searchParams.set('redirect', `/api/chatgpt-mcp/oauth/authorize${requested.search}`)
    return new Response(null, { status: 303, headers: { ...privateHeaders, Location: login.href } })
  }
  if (!managesNews(user)) return new Response('An editor or administrator must approve the connection.', { status: 403, headers: privateHeaders })
  const token = consentToken(flow, user.id, settings)
  const page = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Connect ChatGPT to ARKUS</title>
<main><h1>Connect ChatGPT to ARKUS</h1><p>Signed in as ${escapeArticleHTML(user.name)}.</p>
<p>Allow ChatGPT to import articles and illustrations as ARKUS drafts.</p>
<form method="post" action="/api/chatgpt-mcp/oauth/authorize"><input type="hidden" name="consent" value="${token}">
<button type="submit" name="decision" value="allow">Allow draft imports</button>
<button type="submit" name="decision" value="deny">Deny</button></form></main></html>`
  // A no-referrer document can make browsers submit this same-origin form with Origin: null.
  // Chromium applies form-action to the redirect after a submission as well.
  const callbackOrigin = new URL(settings.redirect).origin
  return new Response(page, { headers: { ...privateHeaders, 'Referrer-Policy': 'same-origin', 'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': `default-src 'none'; form-action 'self' ${callbackOrigin}; frame-ancestors 'none'; base-uri 'none'` } })
}

export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const settings = connectorSettings()
  const { action } = await params
  if (!settings || !['authorize', 'token'].includes(action)) return new Response(null, { status: 404 })
  if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return Response.json({ error: 'invalid_request' }, { status: 415, headers: privateHeaders })
  }
  const bytes = await readBoundedBody(request, 8192).catch(() => null)
  if (!bytes) return Response.json({ error: 'invalid_request' }, { status: 400, headers: privateHeaders })
  const form = new URLSearchParams(bytes.toString('utf8'))
  if (new Set(form.keys()).size !== [...form.keys()].length) return Response.json({ error: 'invalid_request' }, { status: 400, headers: privateHeaders })
  if (action === 'token') {
    if (!clientAuthenticated(request.headers, form, settings)) {
      return Response.json({ error: 'invalid_client' }, { status: 401, headers: { ...privateHeaders, 'WWW-Authenticate': 'Basic' } })
    }
    const result = exchangeGrant(form, settings)
    return Response.json(result ?? { error: 'invalid_grant' }, { status: result ? 200 : 400, headers: privateHeaders })
  }
  if (request.headers.get('origin') !== settings.origin) return new Response(null, { status: 403, headers: privateHeaders })
  const user = await actor(request.headers)
  if (!user || !managesNews(user)) return new Response(null, { status: 403, headers: privateHeaders })
  const flow = consentFlow(form.get('consent') ?? '', user.id, settings)
  if (!flow) return new Response('The approval session expired. Reconnect from ChatGPT.', { status: 400, headers: privateHeaders })
  if (form.get('decision') !== 'allow') {
    const redirect = new URL(settings.redirect)
    redirect.search = new URLSearchParams({ error: 'access_denied', state: flow.state, iss: settings.origin }).toString()
    return new Response(null, { status: 303, headers: { ...privateHeaders, Location: redirect.href } })
  }
  return new Response(null, { status: 303, headers: { ...privateHeaders, Location: grantCode(flow, user.id, settings).href } })
}
