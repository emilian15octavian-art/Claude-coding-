# The band inside Claude (connector)

People paste one address into Claude and ask about our songs. Read-only, no sign-in, stores nothing, public pages only.

- `npm run build && node tools/connector/build.mjs` refreshes `items.json` from the built site.
- Test: `node tools/connector/serve.mjs 8931`, then `uv run tools/connector/test.py http://127.0.0.1:8931/mcp` (official client, 5 real questions).

## Putting it online (needs DIP's yes; the Site session owns `worker/`)
1. In `worker/index.js`: `import { handle } from '../tools/connector/connector.js'` and send the path `/mcp` to `handle(request)`.
2. Normal release. Address: `https://bleedingdebts316.com/mcp`.
3. In Claude: Settings, Connectors, Add, Add custom connector, paste the address, Continue, Add.

Cost: 0 on Cloudflare's free plan while the whole site stays inside its daily limit (100,000 requests, https://developers.cloudflare.com/workers/platform/limits/).
