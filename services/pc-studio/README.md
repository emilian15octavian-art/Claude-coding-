# Band PC studio

Self-hosted tools that run on the band's own computer (plan: `CREATOR-SUITE.md`, audit: `SECURITY_AUDIT.md`).

## Phase 1: Postiz (free, unlimited social accounts)

1. Install Docker Desktop (Windows/Mac) or Docker Engine (Linux).
2. In this folder: copy `.env.example` to `.env`, fill in `JWT_SECRET` and `POSTGRES_PASSWORD` (two long random strings).
3. `docker compose up -d`, then open http://localhost:5000 and create the admin login.
4. Connect channels. **Important:** self-hosted Postiz has no shared login apps, so each network needs a free developer
   app of your own (YouTube: Google Cloud console; Instagram/Facebook: Meta for Developers; TikTok: TikTok for Developers),
   with the client ID and secret in `.env`. Bluesky only needs an app password. X needs a paid API plan: skipped.
5. Tell Claude when it runs: the next step connects the site's posting bots to Postiz's API (posts still go through
   the editor, the viral exam and the duplicate guard first).

Stop: `docker compose down` (your data stays). Update: `docker compose pull && docker compose up -d`.
