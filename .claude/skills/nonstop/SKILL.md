---
name: nonstop
description: Keep working on one goal until it is met, the stop time comes or DIP says stop. Use for "nonstop", "keep going until it's done", "work on this overnight". Saves tokens by continuing in the same turn or waking rarely. Never widens what Claude may do.
---

# Nonstop

Idea from Charlie Hills' `nonstop` skill (DIP's zip, 30 Dec 2026), rewritten for our limits.

## Start: write the mission
`.claude/nonstop/<name>.md` in the scratchpad (private work never goes into this public repo):
```
GOAL:           one sentence
DONE WHEN:      something you can check
STOPS:          date and time, or "when done"
MAY DO ALONE:   list
NEEDS DIP'S YES: publish, send, pay, delete, sign, anything in his name
QUEUE:          next steps, best first
LOG:            time | what | proof
```
Tell DIP the goal, the stop time and the next wake-up.

## Each round
1. Read the mission file, then **anything new from DIP** (`after-cooldown`).
2. Take the top step. Do it. Check it for real. Log it with proof.
3. Blocked? Log why, take the next step. Blocked isn't stopped.
4. The same step failed three times: change the way (`gordian-knot`) or move on.
5. Save (commit or private Doc) before the next step.

## Wake-ups cost tokens
- Work left and nothing to wait for: just keep going, no timer.
- Waiting for something: one wake-up when it should be ready. Never a 20-minute loop.
- All chats share one limit. `node scripts/economy/usage.mjs 3` first; when it's tight, save and wake after the reset.

## Stop
Goal met, time up, or DIP says stop: remove the timer and give one page: done, still open, what needs DIP.
