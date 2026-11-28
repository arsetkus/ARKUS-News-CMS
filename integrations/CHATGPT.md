# Connect ChatGPT to ARKUS

The included remote MCP server exposes `import_chatgpt_draft`. It takes two ChatGPT file attachments and creates a draft in the connected installation. The endpoint, OAuth flow, and draft review screen ship with the CMS.

## Configure the connector

1. Deploy the CMS at a public HTTPS origin and set `ARKUS_ORIGIN` to that origin. Route both `/api/chatgpt-mcp` and `/.well-known/*` through the proxy to the CMS.
2. Sign in as administrator and create a dedicated user with role **Import ChatGPT** and publishing permission disabled. Copy the numeric user ID from its admin URL into `CHATGPT_IMPORT_USER_ID`.
3. Choose an OAuth client ID and generate a secret of at least 32 characters. Put them in `CHATGPT_MCP_CLIENT_ID` and `CHATGPT_MCP_CLIENT_SECRET`. The callback defaults to `https://chatgpt.com/connector_platform_oauth_redirect`. If ChatGPT supplies its connector-specific callback, set `CHATGPT_MCP_REDIRECT_URI` to that exact URL and restart the CMS.
4. In a ChatGPT workspace that allows custom MCP plugins, add a plugin named **ARKUS ChatGPT Bridge** with the server URL `https://your-publication.example/api/chatgpt-mcp`. Use OAuth with static credentials and enter the same client ID and secret in the plugin settings. Follow the workspace's developer mode and publication steps if needed. [Connect and test a ChatGPT plugin](https://developers.openai.com/plugins/deploy/connect-chatgpt)
5. Select **Connect**, sign in to ARKUS as an editor or administrator, and allow draft imports. The OAuth scope is `arkus:drafts:import`.
6. In a chat with the plugin enabled, attach a version 1 JSON file and a separate illustration. Ask ChatGPT to send the package as a draft. It returns a link to the draft in your CMS. The [draft preparation prompt](CHATGPT-PROMPT.md) can help ChatGPT prepare the correct package.

You can also sign in to ARKUS and open **Import ChatGPT Article** at `/admin/chatgpt-import`. Upload the JSON and illustration there. Check sources, verification notes, SEO, and image metadata in the draft. Only an editor or administrator can publish it. Illustrations added to the Media Library are publicly accessible by URL, including illustrations attached to drafts.

## Programmatic imports

For direct imports, set `CHATGPT_IMPORT_TOKEN` to a separate random token of at least 32 characters. Send a multipart POST to `/api/chatgpt-import`, with the token in the Authorization header. Example from the package root:

```sh
curl -X POST https://your-publication.example/api/chatgpt-import \
  -H "Authorization: Bearer YOUR_IMPORT_TOKEN" \
  -F "article=@demo/chatgpt-article.json;type=application/json" \
  -F "illustration=@demo/images/bridge.webp;type=image/webp"
```

A successful import returns HTTP 201 for a new draft or 200 for an updated or identical draft. Retry with the same `externalId` and slug. A conflicting slug, editorial change, previously published article, or different alt text for the same image can return HTTP 409. Include the response's request ID for troubleshooting. The authenticated import log defaults to `data/chatgpt-import.ndjson`.

## Version 1 package

Use the [fictional sample package](../demo/chatgpt-article.json) and [cover illustration](../demo/images/bridge.webp) for setup testing.

| Field | Format |
| --- | --- |
| `schemaVersion`, `origin` | Set `schemaVersion` to 1 and `origin.platform` to `chatgpt`. Optional `origin.model` is limited to 100 characters. |
| `externalId`, `slug` | Stable `chatgpt:` ID with letters, numbers, dots, underscores, or hyphens. Slug uses lowercase words or numbers joined by hyphens and must be distinct from system routes. |
| `title`, `summary`, `body` | Up to 500 characters for title, 160 for summary, and 100,000 for body content. Set `body.format` to `text` or `html`. |
| `category` | Use an existing category slug such as `national`, `politics`, `business`, `law`, `community`, `technology`, `sports`, `culture`, `local`, or `opinion`. |
| `tags`, `seo` | 1–30 tags of up to 65 characters each and 320 joined characters. SEO title and description accept up to 120 and 320 characters. |
| `sources`, `verification` | Include 1–30 source records. Use actual source titles, publishers, and HTTP(S) URLs. `verification.checkedAt` uses ISO 8601 with a time zone. Add optional `verification.notes` up to 2,000 characters. |
| `illustration` | Include filename, caption, and alt text. Caption and alt text accept up to 500 and 250 characters. Static JPEG, PNG, WebP, GIF, or AVIF. |
| Attachments | JSON up to 512 KiB. Image up to 8 MiB and 20 megapixels. |

When ChatGPT cannot download an attachment, reattach the files to refresh their links or use the CMS upload screen. Use your own OAuth credentials for each installation.
