---
name: after-cooldown
description: What to do when a usage limit or cooldown cut the chat. Use when you see "You've hit your limit", an "[inbox]" line, "continue" after a break, or messages from DIP without a finished answer. Reads every missed message in full before any work.
---

# After a cooldown: stop, read, then work

DIP's rule (30 Dec 2026): a message that hit the limit is never cut and never skipped.

1. **Stop.** Don't pick the old task up yet.
2. **Read every message** DIP sent since your last finished answer, whole, oldest first. They are in the chat above. Summarised away? Read them in the transcript: the `[inbox]` line shows how each begins.
3. **List what each one asks**, one line each: links, files, rules, questions. A newer message changes an older one only where they disagree.
4. **Links and files first** (`add-link`), then rules (`learn-from-corrections`), then the work.
5. **Tell DIP in one line** which messages you found, then go on.
6. Before closing: is every line on the list done, or named as open?

## How it stays free
`scripts/memory/inbox.mjs` runs as a plain script when a message arrives. It reads only the end of the transcript, says nothing when nothing was missed, and names each missed message once. No AI, no polling.

## Another chat was cut and stays silent
The daily supervisor looks for chats whose last turn failed. Read what DIP wrote there (`list_events`, kinds `user`), do it or pass it on, and put its links on the shelf.
