---
name: token-economy
description: How every chat, subagent and scheduled task saves tokens and avoids hitting DIP's shared 5-hour limit mid-task. Use before long or repeated work, before creating a scheduled task, when waiting for builds or checks, when a chat grows large, or when DIP mentions tokens, limits, cooldown or economy.
---
# Token economy

**All of DIP's chats share one 5-hour limit.** One heavy chat stops the others: on 24 Dec 2026 at 18:42 UTC it ran out and cut the PhD chat off mid-task.

## What costs (measured 23-25 Dec 2026, supervisor chat)
Cost is roughly **steps x tokens carried per step**. Tool output is small next to that.
| Leak | Measured |
|---|---|
| Long history carried in every step | about 500k tokens a step, 219M re-read on 23 Dec in 431 steps |
| Cold wake-ups (idle over an hour, then everything is loaded again) | 46 times, 21M tokens |
| Unused plugin, skill and tool lists | about 48k tokens in every step |

## Rules
1. **Fewer steps.** Put independent commands in one call. Plan the whole edit, then make it once. When the next steps are already known, chain them with a guard: `build && test && report`, stopping at the first failure, so no extra step is spent saying "now test". Never chain past something that needs reading first, or that sends, deletes, pays or publishes (idea: Microsoft HarnessMinusMinus).
2. **Never wait by looking again and again.** Start slow work in the background and end the turn: the finish message wakes you.
3. **Quick checks first, the full gate once.** Run the few checks your change can break (always html, lint and the page's own check) before the 15-minute gate.
4. **Small answers.** Filter output (`head`, `grep`, `cut`), read parts of files, one contact sheet instead of many screenshots.
5. **Find before reading.** codebase-memory for "who calls this", grep for words, then only those lines.
6. **Scheduled tasks start in a fresh, small chat**, not in a giant one. Daily at most. If nothing changed: stop after the first look, one line.
7. **Messages wake the other chat** and cost it a full load. Shared rules go in Git (`OWNER.md`); message only when the other chat must act now.
8. **Save before you stop.** Commit and write the next step in `SESSIONS.md` after every finished slice, so a limit never loses work.
9. **Big new topic: new chat.** Memory is in Git, so nothing is lost.
10. **Safe order near the limit:** finish, commit and report the current slice; start nothing long.
11. Never save by skipping tests, security checks or DIP's approval, and never by going around a limit (extra accounts, shared logins): that can close his account.

## Tools, only when they earn their place
- `node scripts/economy/usage.mjs 3`: steps, tokens per step and cold wake-ups. Run it before and after a change.
- Set in `.claude/settings.json`: `autoCompactWindow` 300000 (history is tidied earlier), smaller skill list.
- A new "token saver" goes in only if this gauge shows a gain. Output compressors (rtk, context-mode) touch the small part, so they are not the first step.
- `scripts/economy/shorten.py FILE` (Microsoft LLMLingua, toolbelt `llmlingua`, heavy): halves long reading material before it goes to another model. It drops words, so never for rules, lyrics, contracts or public text. It does not shrink this chat.
