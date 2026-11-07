# Platform APIs and algorithms (research agent, November 2026)

Checked via web search (some official docs blocked); verify exact numbers on live docs before building.

| Platform | Free API? | Review | What Cross 316 can automate | Priority |
|---|---|---|---|---|
| Threads | Yes (250 posts/24 h) | None for own/tester accounts | Text, image, video, carousel | **High** (same Meta app) |
| YouTube Shorts | Yes (quota) | Audit for public uploads; private until then | Video uploads | **High** after audit |
| Telegram channel | Yes | None | Text, photo, video (50 MB), audio | **High** |
| Discord | Yes (webhooks) | None | Announcements in own server | **High** (community) |
| Mastodon | Yes | None | Text, image, video, audio | Medium |
| Tumblr | Yes | None (own blog) | Posts | Medium-low |
| TikTok | Yes | Audit likely fails for a single-band tool | Drafts to the TikTok inbox (finish in app) | Post natively |
| LinkedIn personal | Yes | None | Text, image, video | Low |
| Pinterest | Yes | Standard access needs a demo video | Pins | Low |
| X/Twitter | **No free tier** (pay per use, ~$0.015/post) | Card needed | Posts | Low-medium |
| Reddit | Approval required | Manual | Risky for self-promo | Post by hand |
| WhatsApp Channels | **No official API** | — | — | Skip |
| Snapchat | Partner allowlist | — | — | Skip |
| VK | Wall/video rights by request | — | — | Low |
| Bandcamp | No upload API | — | — | Skip |
| SoundCloud | Upload API (registration status unclear) | App registration | Track uploads | Low-medium |

## Setup notes
- **Threads**: add the Threads use case to the Meta app, add the band's Threads account as a tester (accept the invite
  in Threads settings), OAuth with threads_basic + threads_content_publish, then POST /threads → /threads_publish.
- **Telegram**: @BotFather → bot → admin of the channel with "Post messages" → sendMessage/sendPhoto/sendVideo.
- **YouTube**: Cloud project, OAuth consent, refresh token, resumable upload; vertical ≤ 3 min with #Shorts.
  Gotcha: Shorts > 1 min with an active Content ID claim are blocked; keep under 60 s or allowlist the channel.
- **Discord**: channel Integrations → Webhook → POST JSON.

## What algorithms reward now
- **Instagram Reels**: watch time, likes, sends (DM shares; most important for non-followers). Original content is
  favoured; reposts/aggregators and cross-platform watermarks are pushed down. Reels ≤ 3 min recommended to
  non-followers. Trial Reels test on non-followers.
- **TikTok**: interactions weighted by value; hook in the first 6 s (official ads guidance).
- **YouTube Shorts**: viewed vs swiped away is the practical retention signal; every replay counts as a view.
- **Facebook Reels**: originals favoured; minor edits/reposts deprioritised.
- **Threads**: topic tags get more views; replies weighted heavily.
- **Bluesky**: video up to 3 min; reach through Discover and custom topic feeds (get into metal/music feeds).
- **Everywhere**: native original vertical clips, hook in the first seconds, loopable endings, content worth sending to
  a friend, own audio, no watermarks from other apps.
