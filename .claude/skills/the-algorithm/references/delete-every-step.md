# DELETE EVERY STEP (step 2)

Open this when Phase 0 picks DELETE EVERY STEP, at step 2 of RUN THE ALGORITHM on one process, or when ACCELERATE CYCLE TIME routes here because steps are left to delete. The full name of the step is "delete every possible step in a process". Map one process as it is really done and cut it down to the steps the customer pays for. Deleting comes before speeding up or automating, because a step that is gone needs neither.

## Rules

- Work on one process per run. If handed several, pick the one with the most hours or the one the customer feels most, and say why in one line.
- Map the process as it is actually done, not as the manual says. Ask the person who does it.
- One step is one handoff, one decision, or one action that produces something. A step nobody wrote down but that must happen (an approval in someone's head, a file copied between tools) goes in the map marked *inferred*.
- Keep steps that carry a safety, law, money, health or client data rule until evidence says otherwise. Mark them "check with an expert", never delete them on opinion.
- Never invent numbers. Ask once, or estimate, say how, and label it "estimate".
- Numbers marked *default* are our starting values. The user may change them.
- Safety: this function returns a document. It changes no live system, sends nothing, deletes nothing, and never prints or stores a key or password.

## Steps

1. Check for a frame. If QUESTION EVERY REQUIREMENT has run on this process, use its goal, customer, today's number and stretch number, and its keep, change and delete marks. If not, write the frame in short (goal in the customer's words, the customer, today's number, a stretch number; *default* half of today's or better) and flag any requirement you meet that has no source.
   Done when: there is one goal sentence, one customer, today's number and a stretch number.

2. List every step in order with the person who does it and the minutes it takes. If the person struggles, have them explain each step as if to a new hire on day one; the boring parts show what to cut.
   Done when: the before map has every step with an owner and minutes, and inferred steps are marked.

3. Mark each step paid or unpaid: would the customer pay for this step if it were a line on the invoice? Count as paid the work that delivers what they bought, work that wins or keeps customers (marketing, sales, follow-up) and work the team needs in order to deliver. Internal coordination (reports, meetings, status updates) counts as paid only if it changes a decision someone makes.
   Done when: every step is marked paid or unpaid with one line of reason.

4. Delete the unpaid steps. Fold the ones you cannot delete into another step, or move them out of the customer's sight. Find the worst moment for the customer and remove it. *Default* target: remove at least half of the unpaid steps. If you never have to put a step back, you probably did not cut deep enough.
   Done when: every step has one action (keep, delete, fold or hide), and the worst moment is named with what replaces it.

5. Count before and after: all steps, the customer's steps (clicks, forms, visits, waits), the owner's touches, and touch time.
   Done when: all four counts have a before and an after, and every estimate is labelled.

## A short example

The same agency onboarding, as an illustration, not a benchmark. Tool access was requested one tool at a time over a week: fold into one checklist email on day one. The kickoff form went, since the proposal already held its answers. The worst moment for the client was a week of silence after signing: replaced by the day-one email. Steps 23 → 11, customer steps 9 → 4.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Polishing a step that should not exist | Faster or nicer versions of an unpaid step | Delete it, or fold it away |
| The manual map | Steps copied from the SOP, none marked inferred | Ask the person who does it, in order |
| Deleting on a hunch | A safety, legal or money step marked delete with no evidence | Mark it "check with an expert" |
| Counting only our side | No count of the customer's steps | Count clicks, forms, visits and waits |
| The timid cut | Nothing deleted ever had to be put back | Cut deeper; add back only what is missed |

## Reply shape

```
## DELETE EVERY STEP: <process>
Goal: <sentence> · Customer: <who> · Now: <number> · Stretch: <number>

## THE BIGGEST CUT
<the one step whose removal moves the number most, with the number>

## BEFORE → AFTER
| # | Step | Owner | Minutes | Customer pays? | Action (keep / delete / fold / hide) |
Steps: <n> → <n> · Customer steps: <n> → <n> · Owner touches: <n> → <n> · Touch time: <n> → <n>

## THE WORST MOMENT
<the moment the customer feels most · what replaces it>

## WHAT WOULD SHARPEN THIS
<the one measurement that would most change the result>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **THE BIGGEST CUT:** one item only, the largest change to the framed number.
- **Next:** usually SIMPLIFY AND OPTIMIZE on what survives.
- **Status:** `DONE_WITH_CONCERNS` when the step list came from documents only and nobody who does the work confirmed it; `NEEDS_CONTEXT` when no process has been named.
