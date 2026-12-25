# Recovery: rebuild or move the Bleeding Debts 316 website from scratch

Nothing here depends on the old code host (that account was suspended in November 2026 and is no longer used).

## Where everything lives

| What | Where | Notes |
|---|---|---|
| **Code (main copy)** | GitLab: `https://gitlab.com/bleedingdebts316-group/bleedingdebts316-website` (branch `main`) | Cloudflare builds and deploys every push to `main` |
| **Code (mirror)** | Codeberg: `https://codeberg.org/d8one096/bleedingdebts316-website` (private) | Updated automatically by GitLab on every push (Settings → Repository → Mirroring repositories), checked by Claude |
| **Live site** | Cloudflare Workers, project `claude-coding` → `https://claude-coding.bleedingdebts316.workers.dev` | Account of emilian15octavian@gmail.com |
| **Fan wall data, videos, reports** | Cloudflare KV namespace `claude-coding-wall` (id in `wrangler.jsonc`) | Not in git; survives every deploy |
| **Reactions, rate limits** | Cloudflare D1 database `claude-coding-db` (id in `wrangler.jsonc`) | Tables `hits` and `reactions` are created by the worker if missing |
| **Admin password** | Cloudflare → Worker → Settings → Variables and Secrets → `ADMIN_KEY` (type Secret) | Never in git |
| **Full offline backup** | `git bundle` file kept by the band | `git clone bleedingdebts316-full-history.bundle site` restores everything |

## A) Normal change (any computer or any Claude session)

1. `git clone https://gitlab.com/bleedingdebts316-group/bleedingdebts316-website.git site && cd site && npm ci`
2. Edit, then `npm run check` (all checks must pass).
3. `git push origin main` → Cloudflare builds and deploys in about 4 minutes.

A Claude Code cloud session needs a **GitLab token** saved for `gitlab.com` (fine-grained, project
`bleedingdebts316-website`, permission **Code: Push**; username `oauth2`) and, for deploy checks, a
**Cloudflare token** for `api.cloudflare.com` ("Edit Cloudflare Workers" template).

## B) GitLab is gone too → use the Codeberg mirror

1. Clone from Codeberg (or from the bundle file).
2. Create a new code home (new GitLab account/group, or keep Codeberg as main).
3. Cloudflare → Workers → `claude-coding` → Settings → Build → Disconnect → Connect the new GitLab repo, branch `main`,
   **build command `npm run check:deploy`** (the golden rule: a failed check blocks the deploy), deploy command
   `npx wrangler deploy`. (Cloudflare builds automatically from GitLab; for any other host, deploy by hand.)
4. If Codeberg is the only home: deploy by hand from a computer with `npx wrangler login && npx wrangler deploy`.

## C) Start a new Cloudflare account (worst case)

1. `npx wrangler login`, then `npx wrangler deploy` (creates the Worker; the KV namespace is created automatically
   if you remove the `id` line under `kv_namespaces` first).
2. Set the `ADMIN_KEY` secret again (`npx wrangler secret put ADMIN_KEY`).
3. The address becomes `claude-coding.<new-subdomain>.workers.dev`: update `site` in `astro.config.mjs` and
   `src/content/settings/site.json`, then deploy again. Old fan wall posts stay in the old account.

## Built to keep running

- **Golden rule:** a failed check never reaches visitors (`npm run check:deploy` is Cloudflare's build command).
- **No outside services needed to show the site:** pages, photos and fonts are static files served by Cloudflare.
- **Offline:** the service worker keeps pages a visitor has opened, so they load with no signal.
- **Mr. D.O.M. without AI:** if Workers AI is down or its free allowance is used up, he answers from a built-in FAQ.
- **Fan wall without storage:** if KV is unavailable the section simply says nothing is posted yet; pages still work.
- **Pinned versions:** Node 22 (`.nvmrc`, `.node-version`), exact `wrangler` version and `package-lock.json`.

## Rules (why the old account was lost, and how not to lose another)

- **One** schedule (the bot team, every 8 hours) in Cloudflare, with a request budget per shift (`worker/bots.js`).
- **No CI pipelines** on the code host (no `.gitlab-ci.yml`), no automatic commits, no bots that crawl other sites.
- One account per person on each platform; never create extra accounts to get around a block.

## www redirect (25 Dec 2026)
`www.bleedingdebts316.com` is served by the separate Worker `bd316-www-redirect` (301 to the apex). Source and rebuild steps: `infra/www-redirect/README.md`.
