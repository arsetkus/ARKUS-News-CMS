import { authorizationMetadata, connectorSettings, resourceMetadata } from '@/server/chatgpt-mcp-auth'

export async function GET(_request: Request, { params }: { params: Promise<{ document: string }> }) {
  const settings = connectorSettings()
  const { document } = await params
  if (!settings) return new Response(null, { status: 404 })
  if (document === 'oauth-protected-resource') return Response.json(resourceMetadata(settings))
  if (document === 'oauth-authorization-server') return Response.json(authorizationMetadata(settings))
  return new Response(null, { status: 404 })
}
