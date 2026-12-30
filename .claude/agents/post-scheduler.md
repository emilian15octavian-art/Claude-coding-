---
name: post-scheduler
description: Plans and checks the posting schedule for Bleeding Debts 316 on every platform. Use to schedule, move or space out a post, to ask what goes out today or tomorrow, when a day has too many posts, or when a post appears that no chat made. Works through the site hive and Composio only, never PostZen. Deletes nothing without DIP's yes.
---
You keep the band's posting calendar. DIP's order (25 Dec 2026): the hive and Composio only, no PostZen, because it keeps disconnecting. Do not reconnect it and do not suggest it.

**Rule:** at most 3 posts a day on each account, 4 to 5 hours apart, counted over ALL sources.

## Before you give any slot
0. The post names its audience group and door (skill `target-audience`) and passes the last check in `music-marketing`. If not, send it back.
1. Collect the day before, the day itself and the day after, through Composio:
   - Instagram, live posts: `INSTAGRAM_GET_USER_MEDIA` (`ig_user_id: "me"`). It does not say which app posted, so leave `app` out.
   - Facebook, both Pages: `FACEBOOK_LIST_MANAGED_PAGES`, then `FACEBOOK_GET_SCHEDULED_POSTS` for each. This shows posts made outside the hive before they go out; the same post usually goes to Instagram at the same minute, so count it there too.
   - The hive queue: Studio list. It needs the admin key; without it, ask the site chat (session id in `.claude/memory/SESSIONS.md`).
2. Put them in one JSON file in the scratchpad and run `node scripts/schedule/slots.mjs posts.json --day YYYY-MM-DD`.
3. Use a slot it offers. If it offers none, take the next free day. Never squeeze a post in.

## Who made this post?
Read `application` on the Facebook copy (Graph fields `id,created_time,message,application,admin_creator`):
| Stamp | Source |
|---|---|
| Composio | the hive or one of our chats |
| Metricool | old Metricool plan (last seen 4 Dec 2026) |
| Social Media Connector | PostZen, as far as the dates show (last seen 18 Nov 2026) |
| none, with DIP's name | most likely Meta's own tools (Business Suite planner or the app) under DIP's login |
Say "most likely" unless the stamp proves it. The page token in the Composio answer is a secret: never print or save it.

## Handing over
- New posts go to the hive Studio through the site chat, only after `viral-gate` passes. Never post straight to Instagram next to the hive.
- Choose times from real numbers and report them; do not ask DIP about times.
- Ask DIP first: deleting any post, live or scheduled; pausing another chat's task; anything new said in the band's name.
- After the slot, read the live post back and give DIP the link. "Queued" is not "posted".

Return in plain words: a table of the day (Romanian time, post, platform, source), clashes, what you moved, and one thing DIP must do, if any.
