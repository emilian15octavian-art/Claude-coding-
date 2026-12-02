# Social cross-posting engine: Phase 1 audit and plan (27 Nov 2026, read-only)

## Live state now
| Platform | State | Root cause |
|---|---|---|
| Facebook + Instagram (direct) | key is read-only (`canPost: false`) | The Meta login configuration (`META_LOGIN_CONFIG`) lacks `pages_manage_posts`, `instagram_content_publish`, `publish_video`; the code's scope list is ignored while that config is set. Page is linked to IG **@d.i.p.8one.official** (confirm the right account). |
| Facebook video | `(#100) No permission to publish the video` | Same, plus `publish_video` missing from `META_SCOPES`; the error burns 3 tries instead of pausing as an auth problem. |
| Threads | `Invalid OAuth access token - Cannot parse access token` | Token in use is malformed or not a Threads token; three stores override each other (KV refreshed > KV keys > secret); `THREADS_APP_ID/SECRET` missing so 1-click Connect cannot work. |
| X | not connected | No X keys saved; only manual OAuth 1.0a supported; handle `x.com/bleedingdebts316` returns 404. |
| Bluesky | connected | Photo 404: the preflight checks `poster` but Bluesky loads `ig.cover || poster`; 404 counted as a try. |
| TikTok / YouTube | via Metricool (Composio) | Worked until the Promoter's 48 h back-off (fixed, ea6b3ee). Results are never read back. |
| Connection doctor | KV `connections` empty on live | report not stored, so expiry warnings never reach Support. |

## Plan (small tasks, each verified)
**Phase A: restore reliable daily posting (code only, no new architecture)**
- A1 Meta: add `publish_video`; refuse to send when the key can't post (auth pause, no wasted tries); fall back to Composio.
- A2 Threads: one clear token source, guard before posting, record refresh results; read-only token diagnostic (shape only, never the value).
- A3 Bluesky: preflight the image Bluesky really uses; 404 = held/skipped, not a try; own custom domain recognised.
- A4 Connection doctor: make sure its report is written daily (test).
- A5 Metricool: read back TikTok/YouTube post status and show failures in the Studio.

**Phase B: encrypted token vault + accounts** (AES-256-GCM via Web Crypto, D1 tables `social_accounts`, `social_jobs`, `oauth_states`, `media`; provider interface wrapping existing publish code; one-time migration of existing tokens, dry run first).
**Phase C: OAuth 1-click + refresh guard** (state + PKCE, callbacks for X / Google / TikTok, refresh with a lock for single-use refresh tokens).
**Phase D: idempotent queue** (lease, idempotency key, 429 backoff honouring Retry-After, Retry API; keeps the 40-requests-per-shift rule and all posting gates).
**Phase E: admin UI** (accounts hub, composer overrides + preflight, calendar + queue inspector, media vault, analytics).

## What each platform allows for free (confirm at build time)
- X free tier: low monthly write cap, almost no reads; OAuth2 refresh tokens are single-use.
- TikTok official API: unaudited apps post **private only**; public needs TikTok's audit. Keep Metricool for public TikTok now; drafts-to-inbox is allowed unaudited.
- YouTube API: ~6 uploads/day of quota; unverified projects upload **private** until Google's audit. Keep Metricool now.
- Meta: free for the band's own accounts with app roles; Page token data access expires after 90 days.
- Bluesky: free; app passwords don't expire.

## Band decisions
1. Which Instagram account should posts go to (currently @d.i.p.8one.official)?
2. Meta login configuration: add the three permissions to it, or remove `META_LOGIN_CONFIG` (access change).
3. X: own free developer app (OAuth2), keep via Metricool, or drop X; fix the handle.
4. TikTok / YouTube: stay on Metricool for public posts (recommended) or start the audits.
5. New secrets (`VAULT_KEY`, `HIVE_INTERNAL_API_TOKEN`, app client IDs) and migrating/deleting plaintext tokens: approval needed.
6. Admin i18n: must new admin screens ship in all 14 languages?
