# Hive Connectors: our own Metricool, inside the admin page (DIP, 10 Dec 2026)

DIP: "We need to use a connector directly in the hive, Composio does not allow. Reverse-engineer the same system as
Metricool in our hive admin page and connect all media from there."

## Why posts stopped (evidence, 10 Dec)
- Metricool (brand 8106502) answers every post with providers[].status = ERROR, "You have reached your Metricool account
  limit." TikTok since ≥ 8 Dec, all 6 YouTube Shorts of 10 Dec, Threads too. The Studio wrongly shows them ok/"scheduled".
- Composio has no TikTok or Threads connection; its default YouTube account has no channel.

## How Metricool works (the system we copy)
Metricool owns one **developer app per platform** (TikTok, Google/YouTube, Meta, X …) that the platforms have **audited**.
A user clicks "connect", logs in on the platform (OAuth 2.0), Metricool stores the user's access + refresh tokens and
posts through the platforms' official publishing APIs on a schedule, refreshing tokens before they expire. Nothing secret
or reverse-engineered: the value is the approved apps + token care + one queue. Postiz (AGPL-3.0, self-hosted) is the same
design in the open; we use it as a **reference only** (no AGPL code copied into the site).

## The audit wall (official docs, checked 10 Dec 2026)
| Platform | Our own new app before audit | What lifts it |
|---|---|---|
| TikTok Content Posting API | Direct post: **private only**, ≤ 5 posting users / 24 h ([guidelines](https://developers.tiktok.com/doc/content-sharing-guidelines), [FAQ](https://developers.tiktok.com/doc/getting-started-faq)). **Upload to inbox** works: the video lands in DIP's TikTok inbox, he publishes it in the app (2 taps). | TikTok app audit (use case, posting UX, privacy policy, demo video) |
| YouTube Data API `videos.insert` | Uploads from unverified projects created after 28 Jul 2020 are **locked private** ([videos.insert](https://developers.google.com/youtube/v3/docs/videos/insert)); 100 uploads/day quota | YouTube API audit form + Google OAuth verification |
| Instagram / Facebook (Graph API) | Already direct: META_PAGE_TOKEN + the band's own Meta app, works today | — |
| Threads API | Direct token exists but is invalid ("Cannot parse access token") | New long-lived token (Meta app) |
| Bluesky | App password, no audit, works | — |
| X API | Paid tiers only for posting | DIP's choice |

## Build (thin slices)
| Slice | Owner | What |
|---|---|---|
| HC-0 | DIP | Create the developer apps (only the account owner can): TikTok for Developers app (Content Posting API, scopes `video.upload` + `video.publish` + `user.info.basic`, redirect `https://bleedingdebts316.com/api/fans/admin/oauth/tiktok/callback`); Google Cloud project with YouTube Data API v3 + OAuth client (redirect `…/oauth/youtube/callback`). Paste client id/secret in admin → 🔑 Connections and keys (never in chat). |
| HC-1 | site session (worker/) | `worker/oauth.js`: `/api/fans/admin/oauth/<p>/start` (state + PKCE in KV, 10 min) → callback → tokens AES-GCM-encrypted in KV (`conn:<p>`), refresh before expiry, revoke. Admin key required on start; callback checks state. |
| HC-2 | site session | Courier publishers: `tiktok.js` (inbox upload by default: FILE_UPLOAD/PULL_FROM_URL → `publish_id` → status poll; direct post switch for after the audit), `youtube.js` (resumable upload to DIP8ONE, store video id, never re-upload). Read-back maps every non-success to `ok:false` with the platform's own words. Metricool route off while it reports "account limit". |
| HC-3 | this session (admin UI) | 🔌 **Connections hub** card (Settings): one row per platform with status (connected as @handle, token expiry, audit state: private-only / inbox / public), Connect / Reconnect / Disconnect buttons, last post result, and plain-language fixes. Tests in check:admin. |
| HC-4 | this session (drafts) + DIP (submits) | Audit packs: TikTok app review and YouTube API audit texts (use case, data use, posting UX screenshots from the admin, demo video script), linked to the site's privacy and terms pages. |
| HC-5 | both | e2e: connect (mocked OAuth) → queue → publish → read-back on every platform; then one real post per platform with DIP watching. |

## Honest timeline
- Instagram, Facebook, Bluesky: posting today.
- TikTok: inbox flow (DIP taps publish) as soon as HC-0..HC-2 land; fully automatic public posts only after TikTok's audit.
- YouTube: private uploads until Google's audit, so until then YouTube stays manual or needs Metricool (paid) as a stop-gap.

## HC-1 ↔ HC-3 contract (the admin card is built to this, 11 Dec)
- `GET /api/fans/admin/studio` adds `oauth: true` once the connector routes are deployed (the card never calls a route that is not there).
- `GET /api/fans/admin/oauth/status` → `{ platforms: [{ id: 'tiktok'|'youtube'|…, connected, handle?, expires?, audit?: 'inbox'|'private'|'public', configured?: false when the app keys are missing, lastPost?: { ok, at, error? } }] }`
- `POST /api/fans/admin/oauth/<id>/start` → `{ url }` (the card opens it); `POST /api/fans/admin/oauth/<id>/disconnect` → `{ ok }`.
