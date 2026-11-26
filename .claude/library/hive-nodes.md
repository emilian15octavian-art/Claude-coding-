# Hive nodes

| Node | What runs there | How to reach it |
|---|---|---|
| Cloudflare Worker (live site) | 51 bots on cron `37 2,8,11,16,18,20 * * *`; Courier, Fixer, Growth, Promoter… | admin API (proxy injects the admin key in cloud sessions); hive-desk skill |
| Claude cloud session (this repo) | Building, checks, daily `autonomous-growth` (03:13 UTC scheduled task) | work branch `ccr-31f08bec-3on9cf`; ListAgents / SendMessage |
| Band's PC | Postiz, Ollama, Open Notebook, ComfyUI (approved, not set up yet); `claude-auto` failover stack | Remote Control (not attached yet) |
| Band's phone | Claude app (Remote Control viewer) | — |
| GitLab `main` | Production deploys (Cloudflare Workers Builds) | push needs the band's approval |
| Google Drive "BD 316" | Reels, lyrics (official), audio masters | Google Drive MCP / Composio |
