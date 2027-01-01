# SIMPLIFY AND OPTIMIZE (step 3)

Open this when Phase 0 picks SIMPLIFY AND OPTIMIZE, or at step 3 of RUN THE ALGORITHM on one process. Make what survives the cut so plain that a new person could run it without a manual. Simplify only what has already been cut: a simpler version of a step that should not exist is wasted work.

## Rules

- Work on one process per run, and only on steps that survived DELETE EVERY STEP. If there is no cut on record and the process plainly holds unpaid steps, say which and route to DELETE EVERY STEP first.
- Fix each problem where it starts, not further down the line.
- Never invent numbers. Ask once, or estimate, say how, and label it "estimate".
- Numbers marked *default* are our starting values. The user may change them.
- Safety: this function returns a document. It changes no live system, sends nothing, deletes nothing, and never prints or stores a key or password.

## Steps

1. Load the cut. Use the after list from DELETE EVERY STEP and its frame. If there is none, list the steps as they are done (with owner and minutes) and mark the Status `DONE_WITH_CONCERNS`, saying the cut was skipped.
   Done when: you have the surviving steps with owner and minutes.

2. Write one sentence that says what good looks like, so a manual is not needed.
   Done when: the sentence exists and a new person could check their own work against it.

3. Replace free-text notes with a short fixed list of statuses (for example: waiting, in progress, done, blocked).
   Done when: every step ends in one status from the list.

4. Fix each problem where it starts. For every rework loop, correction or "send it back" in the map, name the earlier step that causes it and change that step.
   Done when: every rework loop has a cause and a change at the source, or is marked "none found".

5. Write the after map so someone new could run it: numbered, an owner and minutes on every step.
   Done when: the after map is numbered, every step has an owner, and a new person could follow it without asking.

6. Count before and after: all steps, the customer's steps (clicks, forms, visits, waits), the owner's touches, and touch time. The before is today's process, before any cut.
   Done when: all four counts have a before and an after, and every estimate is labelled.

## A short example

The same agency onboarding. Good looks like: "the client has every login and a first-call date within one working day of signing." Statuses: waiting on client, in progress, done, blocked. A rework loop (the designer asking the client for brand files twice) was fixed at the source by adding brand files to the day-one checklist.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Simplifying the uncut | A cleaner version of a step nobody pays for | Route to DELETE EVERY STEP |
| Free-text status | Notes like "sort of done, waiting on Sam" | A fixed list: waiting, in progress, done, blocked |
| Fixing downstream | A checker added at the end to catch an early mistake | Change the step that makes the mistake |
| The manual | A ten-page guide instead of one sentence | One sentence of what good looks like, and the after map |

## Reply shape

```
## SIMPLIFY AND OPTIMIZE: <process>
Goal: <sentence> · Customer: <who> · Now: <number> · Stretch: <number>

## AFTER MAP
1. <step> · <owner> · <minutes>
Good looks like: <one sentence> · Statuses: <fixed list>

## FIXED AT THE SOURCE
| Problem | Where it showed | Where it starts | Change |

## COUNTS
Steps: <n> → <n> · Customer steps: <n> → <n> · Owner touches: <n> → <n> · Touch time: <n> → <n>

## WHAT WOULD SHARPEN THIS
<the one measurement that would most change the result>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Next:** usually ACCELERATE CYCLE TIME if the after map is still slow, or AUTOMATE LAST on the step that repeats most.
- **Status:** `DONE_WITH_CONCERNS` when the step list came from documents only and nobody who does the work confirmed it, or when the cut was skipped; `NEEDS_CONTEXT` when no process has been named.
