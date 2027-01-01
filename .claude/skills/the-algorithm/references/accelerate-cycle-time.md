# ACCELERATE CYCLE TIME (step 4)

Open this when Phase 0 picks ACCELERATE CYCLE TIME ("why does this take so long", "find the bottleneck", "speed this up"), or at step 4 of RUN THE ALGORITHM on one process. Measure one process from the customer's start to the customer's finish (cycle time), compare that with the minutes anyone actually works on it (touch time), and find where work waits. The gap between the two is where the speed is. Speed up only a process that has already been cut, because speeding up a step that should not exist wastes the work.

## Rules

- The gate: never speed up a process that still has steps to delete. Route it to the earliest step it fails: QUESTION EVERY REQUIREMENT when the leftover steps are approvals, sign-offs or rules; DELETE EVERY STEP otherwise.
- Measure from the customer's start to the customer's finish, not one person's part of it.
- Never invent times. Use timestamps from email, the booking or order system, customer records, invoices or spreadsheets. If there are none, estimate, say how, label it "estimate" and name the measurement that would replace it.
- Speed never overrides safety, law or a person's approval on an outward action.
- One fix per run, on the pile.
- Numbers marked *default* are our starting values. The user may change them.
- Safety: this function returns a document. It reads records only, changes no live system, sends nothing, and never prints or stores a key or password.

## Steps

1. Check the gate. Look for a cut on this process: an after map from DELETE EVERY STEP (or from RUN THE ALGORITHM on one process) with before and after counts, and no step marked delete that is still being done. If there is none, stop. Reply in the blocked shape: `ACCELERATE CYCLE TIME: BLOCKED` · the steps still to cut · `Next: QUESTION EVERY REQUIREMENT` (when they are approvals, sign-offs or rules) or `Next: DELETE EVERY STEP` (otherwise) · `Status: BLOCKED`.
   Done when: you have either a cut process to measure, or a `BLOCKED` reply that names the earlier step to run.

2. Define the clock: a start event and a stop event the customer would recognise. Examples: enquiry received to quote in the customer's inbox; order placed to parcel delivered; booking request to appointment confirmed; signed contract to first deliverable.
   Done when: both events are written down and can be found in a record.

3. Measure cycle time on recent real runs (*default*: the last 10). Give the median and the worst.
   Done when: you have both figures, each with its source or an "estimate" label.

4. Measure touch time: the minutes anyone actually worked on one run. Subtract it from cycle time to get the gap, and work out the share of time spent waiting.
   Done when: cycle, touch, gap and the waiting share are written down.

5. Find the pile: the place where work waits. In a service business the pile is usually a queue: unanswered emails, quote requests waiting for a site visit, drafts waiting for review, orders waiting to be packed. Count what is in it today.
   Done when: the pile has a location and a count.

6. Walk upstream to the cause. Ask why work waits there: an approval, batching, missing information, one person everything goes through, a handoff between tools or people, a target that rewards the wrong thing. Back the cause with evidence (a timestamp pattern, a message thread, the person's own account).
   Done when: one cause is named with its evidence.

7. Pick one fix on the pile. Common ones: run stages side by side instead of one after another; move the person who decides closer to the work; give everyone the same live numbers; sort work at the front so small jobs do not wait behind big ones; work in smaller batches. Say the cycle time you expect after it.
   Done when: there is one fix, one owner and an expected cycle time.

8. Set a weekly speed target on the new process (*default*: 25 percent faster than this week). Push toward it and watch where it breaks; the break is the next pile.
   Done when: there is a target for this week and next week, and a line on where it is likely to break.

9. Turn the gap into money or hours: days of work in progress, days until paid, or the owner's hours a week.
   Done when: there is a before and after figure in money or hours, estimates labelled.

## A short example

A plumbing business, as an illustration. Clock: quote request in to quote in the customer's inbox. Median 5 days, worst 9, touch time 50 minutes. The pile: 14 requests waiting for the owner's Friday evening quoting session (batching, one person). Fix: a fixed price sheet for the six most common jobs so the office sends those quotes the same day; only unusual jobs wait for the owner. Expected median: 1 day.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Speeding up the old way | A speed target on a process nobody has cut | Route to DELETE EVERY STEP first |
| Inside clock | The clock starts when the team picks it up, not when the customer asked | Start and stop where the customer feels it |
| Working harder | The fix is "everyone go faster" | Fix the cause of the pile |
| Ten fixes | A list of improvements with no pile named | One fix, on the pile |
| Averages only | One average hides the runs that took two weeks | Median and worst |

## Reply shape

```
## ACCELERATE CYCLE TIME: <process>
Clock: <start event> → <stop event>
Cycle: <median> (worst <n>) · Touch: <n> · Gap: <n> (<n> percent waiting)

## THE PILE
Where: <stage> · How much: <count> · Cause: <reason> · Evidence: <what shows it>

## THE FIX
<one change> · Owner: <who> · Expected cycle after: <n>

## SPEED TARGET
This week: <n> · Next week: <n> · Likely to break at: <stage>

## MONEY OR HOURS
<days of work in progress, days to paid, or owner hours: before → after>

## WHAT WOULD SHARPEN THIS
<the missing timestamp or count>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Next:** AUTOMATE LAST when the fix involves a machine or an agent; WEEKLY CADENCE to track the speed target each week.
- **Status:** `BLOCKED` when the gate in step 1 fails (name DELETE EVERY STEP in `Next`); `DONE_WITH_CONCERNS` when cycle or touch time is an estimate; `NEEDS_CONTEXT` when there is no start or stop event anyone can find in a record.
