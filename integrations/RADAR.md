# Configure News Radar

News Radar manages ranked topics, evidence review, morning briefings, manual scans, and drafts in the CMS. The included Node worker supplies topics from a local JSON file or an HTTPS JSON endpoint that you control. The worker uses the same signed bridge contract as the original CMS. Supply your own feed generator for live monitoring.

## Configure the worker

1. Generate one Ed25519 key pair and keep the private key with the worker. For example, from the CMS root, after setup:

   ```sh
   openssl genpkey -algorithm Ed25519 -out data/radar-bridge-private.pem
   openssl pkey -in data/radar-bridge-private.pem -pubout -out data/radar-bridge-public.pem
   ```

2. Set the CMS's `ARKUS_RADAR_PUBLIC_KEY_FILE` to the public key path, or use the default path in the example. The CMS stores Radar work in `data/radar-newsroom.sqlite` by default. Set `ARKUS_TIME_ZONE` to the newsroom's IANA time zone, such as `Europe/London`, for the 08:00 briefing.
3. Set these variables for the worker: `ARKUS_ORIGIN` pointing to the CMS, `ARKUS_RADAR_PRIVATE_KEY` pointing to its private key, and `ARKUS_RADAR_FEED` pointing to the topic file or HTTPS URL. On a separate host, provide those environment values independently of the CMS. Keep both hosts' clocks synchronized.
4. Run `node --env-file-if-exists=.env integrations/radar-worker.mjs` and schedule it every minute from the project directory. In **Newsroom → News Radar**, an administrator can request an extra scan and review the results.

Use [the fictional demo feed](../demo/radar-feed.json) locally to see the contract. Each topic uses a stable positive numeric `id`, title, score from 0 to 100, region (`regional` or `national`), and one to five sources. Each source includes a title, HTTP(S) URL, and optional publisher and excerpt. The worker prioritizes high scores. The CMS keeps up to ten morning topics and up to five extra scan results, and requires two independently corroborating sources for AI drafts. A single-source item can appear for manual review.

A configured AI provider is required to generate drafts. The newsroom can add verified social-media tips and corroborating evidence. Review resulting drafts before publishing.
