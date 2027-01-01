# QUESTION EVERY REQUIREMENT (step 1)

Open this when Phase 0 picks QUESTION EVERY REQUIREMENT, or at step 1 of RUN THE ALGORITHM on one process. It frames one process and traces every rule it obeys back to a source, so nothing is kept only because "we always do it". Requirements come before steps: a rule that goes takes its steps with it.

## Rules

- Work on one process per run. If handed several, pick the one with the most hours or the one the customer feels most, and say why in one line.
- Every requirement needs a source: a person, a document, a law, a tool. "It has always been like this" is not a source; it is the class "habit".
- Keep rules about safety, law, money, health and client data until evidence says otherwise. Mark them "check with an expert", never delete them on opinion.
- When two documents give different rules, list both as one row with class "conflict" and action "owner picks one". Until the owner picks, the stricter rule applies.
- Never invent numbers. Ask once, or estimate, say how, and label it "estimate".
- Numbers marked *default* are our starting values. The user may change them.
- Safety: this function returns a document. It changes no live system, sends nothing, deletes nothing, and never prints or stores a key or password.

## Steps

1. Frame the process. Write the goal in the customer's words, who the customer is (whoever the output is finally for), today's number (steps, minutes, days or clicks) and a stretch goal the current way of working cannot reach by tuning (*default*: half of today's number or better). If the owner's own time is what the process burns, count the owner's touches too.
   Done when: there is one goal sentence, one customer, today's number and a stretch number.

2. List every requirement the process obeys: rules, approvals, sign-offs, forms, tool defaults, "best practice", habits and anything called impossible. For each, write where it came from, give it a class from the table, and mark it keep, change or delete.
   Done when: every requirement has a source and a class, and none is kept only because "we always do it".

   | Class | The test | Default action |
   |---|---|---|
   | Law or regulation | Can you point to the text? | Keep what the text says, and no more |
   | Safety | Could someone get hurt? | Keep; change only with expert evidence |
   | Hard limit | Is it a real limit, or a limit of today's method? | Keep, and look for a method that avoids it |
   | Someone's caution | Is there data behind it? | Keep what the data supports |
   | Tool or vendor default | What breaks if we skip it? | Test it |
   | Habit | Who decided, and when? | Delete or redesign |
   | Same rule for every case | Does it treat very different cases the same? | Split it by case |
   | "Can't be done" | Who tried, and what exactly failed? | Treat it as unsolved |
   | Conflict | Two documents say different things | Owner picks one; the stricter applies until then |

3. Name the biggest cut: the one requirement whose removal or change moves today's number most, with the number.
   Done when: one requirement is named with the expected change.

## A short example

An agency's client onboarding, as an illustration of the output, not a benchmark. The kickoff form asked for details already in the signed proposal: habit, delete. Three people signed off the welcome pack: someone's caution with no data behind it, change to one approver. The contract's data clause: law, keep, check with an expert before touching it.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Sourceless rule | A requirement with "always done this way" as its source | Class it "habit" and ask who decided |
| Deleting on a hunch | A safety, legal or money rule marked delete with no evidence | Mark it "check with an expert" |
| A tuning target | A stretch number today's process could reach by working harder | Set it where only a different way of working gets there |
| Silent conflict | Two documents disagree and one is quietly picked | List both; the owner picks; the stricter applies until then |

## Reply shape

```
## QUESTION EVERY REQUIREMENT: <process>
Goal: <sentence> · Customer: <who> · Now: <number> · Stretch: <number>

## THE BIGGEST CUT
<the one requirement whose removal or change moves the number most, with the number>

## REQUIREMENTS TRACED
| Requirement | Source | Class | Keep / change / delete | Evidence |

## CHECK WITH AN EXPERT
<every safety, law, money, health or client data rule touched, or none>

## WHAT WOULD SHARPEN THIS
<the source or document that would most change a row>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Next:** usually DELETE EVERY STEP on the same process, carrying this frame.
- **Status:** `DONE_WITH_CONCERNS` when a requirement's source could not be found or a conflict is still open; `NEEDS_CONTEXT` when no process has been named.
