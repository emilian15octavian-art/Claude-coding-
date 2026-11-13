---
name: connect-apps
description: Reach an outside app (Canva, YouTube, Instagram, TikTok, Gmail, Notion, Drive and others) when its own connector is missing or failed to connect. Use before saying an app is unavailable.
---

# Connect an app through Composio

1. Load the Composio tools with ToolSearch (`COMPOSIO_SEARCH_TOOLS`, `COMPOSIO_MANAGE_CONNECTIONS`, `COMPOSIO_MULTI_EXECUTE_TOOL`).
2. `COMPOSIO_SEARCH_TOOLS` with one query per action. Keep the returned session id and pass it to every later call.
3. If the app has no active connection, call `COMPOSIO_MANAGE_CONNECTIONS` with action `add`. Give the user the link as a clickable link, one app at a time unless they asked for several. Links expire in 10 minutes. Never ask for a password, token or code in chat.
4. When the user says it is done, call `COMPOSIO_MANAGE_CONNECTIONS` with action `list` and continue only when the status is `active`.
5. Run tools with `COMPOSIO_MULTI_EXECUTE_TOOL`, using only slugs and fields the search returned.

Rules that still apply through any connector: posting, sending or deleting on the band's accounts needs the user's go-ahead for that action; no Spotify links in posts; no fake engagement; cold emails are drafted, never sent automatically; the user's email address is private.
