# WEEKLY CADENCE

Open this when Phase 0 picks WEEKLY CADENCE ("weekly review", "what should we work on this week", "which bets do we kill"), or when an `ops-reviews/` folder or new runs in `agents/*/runs.md` meet a request to review. The weekly cadence is where urgency and accountability live: one short session a week that solves problems instead of reporting status. Two or three problems at most, each with one owner, a number now and a target, and one experiment small enough to finish by next week. The same session moves agents up the ladder when they have earned it, down when they slip, and drops bets that miss their date.

Handed: `automation-map/automation-map.json` from RUN THE ALGORITHM, the run logs in `agents/*/runs.md` from AUTOMATE LAST, and last week's session in `ops-reviews/`.

## Rules

- Two or three problems. Never more.
- One owner per problem, by name or role.
- Every row has a number now and a target. A row with no number gets "measure it this week" as its experiment.
- A problem on an earlier step outranks one on a later step: a job that should be deleted beats a slow process, and a slow process beats an automation.
- The person leading the session is an informed leader: they know the details of each row well enough to help solve it.
- A row with no progress for three sessions in a row (*default*) changes its approach or its owner, and the session says which.
- Numbers marked *default* are our starting values. The user may change them.

## Safety

- This function writes files only: `ops-reviews/<YYYY-MM-DD>.md` and agreed updates to `automation-map/automation-map.json`.
- It sends no messages and books no meetings. The owner adds the next session to their own calendar.
- It never switches an agent on, off or onto a schedule. It recommends the change; the user makes it, or says yes first.
- It reads logs read-only and never prints a key or password.

## Steps

1. Load the inputs: the Automation Map, every `agents/*/runs.md`, and the latest file in `ops-reviews/`. If there is no map, stop and route to RUN THE ALGORITHM.
   Done when: you have the map, the logs and last week's rows (or "first session").

2. Review last week's rows one at a time: what was tried, what was learned, the number now. If a row has stalled for three sessions, write the new approach or the new owner.
   Done when: every row from last week has a result and a number, or is marked dropped with a reason.

3. Pick this week's two or three problems. Rank by the order of the steps, then by hours at stake. For each, write the owner, the number now, the target, this week's experiment, the blocker and who clears it.
   Done when: there are no more than three rows, and each has all six fields.

4. Check the rungs. For each job in the map, count accepted runs in a row since its last gate. Five new accepted runs in a row (*default*) means re-run the AUTOMATE LAST gate for its next rung: rung 3 for a job learned by hand, rung 4 only for a skill with those runs recorded at rung 3. A rejected or failed run, a cost cap reached, or any outward action taken without approval means recommend moving it down a rung or switching it off.
   Done when: every job with an agent has a line: up, stay or down, with the count that decided it.

5. Check the bets. Each bet (a new agent, a new offer, a new process, a RADICAL RETHINK test) has a milestone, a number and a kill date (*default*: 60 days from its start). A bet past its date without its number is recommended for dropping, with one line on what was learned so it can be picked up later.
   Done when: every bet has a status: on track, at risk, or drop.

6. Show the board and ask the user to agree the rung changes and any drops. Then write `ops-reviews/<YYYY-MM-DD>.md` in the reply shape below, and update `rung_now`, `rung_next` and `next_moves` in the map for the changes they agreed.
   Done when: the session file exists and the map reflects only the agreed changes.

7. Set the next session date (*default*: one week from today) and who needs to be there: the owners of the rows and the person who clears blockers.
   Done when: the date and the people are written in the session file.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| The status meeting | Everyone reports, nothing is decided | Each row ends with an experiment, an owner and a number |
| Ten priorities | More than three rows | Pick three; the rest wait |
| Rows with no number | "Improve onboarding" | Number now, target, and how it is measured |
| Promotion on feel | "It seems fine, let it run on its own" | Five accepted runs in a row, then the AUTOMATE LAST gate |
| Bets that never die | A bet months past its date | Kill date set at the start, kept |
| The absent leader | The person leading cannot say what blocks a row | The leader learns the row before the session |

## Reply shape

```
## WEEKLY CADENCE: <business> · <YYYY-MM-DD>

## LAST WEEK
| Problem | Tried | Learned | Number now | Next |

## THIS WEEK
| # | Problem | Step | Owner | Now → target | Experiment | Blocker | Who clears it |

## RUNGS
| Job | Agent | Accepted in a row | Move (up / stay / down) | Action |

## BETS
| Bet | Milestone | Number | Kill date | Status |
Dropped: <bet> because <number missed> · Learned: <one line>

## NEXT SESSION
<date> · In the room: <owners and blocker-clearer>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Step:** which of the five steps the problem sits on: question, delete, simplify, accelerate, automate.
- **Next:** the AUTOMATE LAST gate for any job ready for its next rung; a step function when a problem needs depth; next week's session.
- **Status:** `BLOCKED` when there is no Automation Map; `DONE_WITH_CONCERNS` when a row has no measured number; `NEEDS_CONTEXT` when the owner of a row is unknown.
