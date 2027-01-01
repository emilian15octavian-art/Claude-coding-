# RUN THE ALGORITHM

Open this when Phase 0 picks RUN THE ALGORITHM: a broad request about the whole business ("audit my business", "what should I automate", "where do my hours go"), an `automation-map/` folder to refresh, a `jobs-draft.md` to resume, or a request to run all five steps on one process.

Two modes:

- **Whole business** (the default): interview the owner, list every job that repeats each week, and give each job one verdict: stop it, keep it by hand, run it by hand until it is learned, or turn it into an AI agent. The result is the Automation Map: two files the other functions read.
- **One process:** run the five steps in order on one named process. See "One process" at the end of this file.

The order is the point: question a job and cut it before anyone speeds it up, and automate last.

## Rules for this function

The shared rules in SKILL.md apply (client data check, provisional verdicts, one question at a time, look facts up first, no invented numbers, *default* numbers, the evidence rule and the ladder). In addition:

- Hours for a job several people do together are person-hours (a 2-hour meeting with six people is 12 hours).
- Keep rules about safety, law, money, health and client data until evidence says otherwise. They are checked with an expert, never deleted on opinion.
- This function reads files the owner points to and writes only inside `automation-map/` in the working folder.

## Steps (whole business)

1. Check the working folder for `automation-map/automation-map.json`. If it exists, read it and ask whether to refresh it or start over. Before writing over it, keep the old copy as `automation-map/automation-map-<old date>.json`. If `automation-map/jobs-draft.md` exists, an earlier interview stopped part way: read it, say which jobs it holds, and resume from the first question it leaves open.
   Done when: you know whether this is a new map, a refresh or a resumed draft, and no earlier work can be lost.

2. Run the interview in `references/interview.md`, one question at a time, in order. Skip any question the files already answer and say what you found instead.
   Done when: you have the business in one sentence, the offer and price, who pays, the team and their hours, the tools, where the owner's hours go, and what a person must always do or approve. The team's hours may be "unknown"; that does not block the run.

3. List every recurring job of support work around the core paid work. The core paid work itself (for a clinic, treating patients) is not audited as a job; write it in one line as `core_work`. A job is anything done weekly or more often, plus monthly jobs turned into a weekly figure (4 hours a month = 1 hour a week). Name each job as a verb and an object ("Answer new enquiries", "Chase unpaid invoices"). Give each an owner, hours a week and runs a week. If there is no basis for an hours estimate, write `null`, set `"estimate": true`, and say in the reason what to measure. Add the hours up and compare with the hours the team works; the hours not listed go into `hours_not_listed` (`null` when the team's hours are unknown).
   Save the list as `automation-map/jobs-draft.md` as soon as the first job exists, even mid-interview, and update it after each answer, so nothing is lost if the session stops.
   Done when: every job has all four fields, `core_work` is one line, `hours_not_listed` is a number or `null`, and the draft file matches the list.

4. Steps 1 to 3 of the method, in quick form, on each job, with three questions. Should it exist? It should if the customer would pay for it (delivering what they bought, winning or keeping customers through marketing, sales and follow-up, or work the team needs in order to deliver), or law or safety requires it, and nothing else already does it; internal coordination stays only if it changes a decision someone makes. What does the customer get from it? Which of its steps are not paid for? For a full cut of one job later, use QUESTION EVERY REQUIREMENT and DELETE EVERY STEP.
   Done when: every job has one line on whether it should exist and which steps, if any, can go.

5. Step 5 in quick form: run the AUTOMATE LAST gate on each job in its quick mode (`references/automate-last.md`, stage 1), using the six gate questions, the rung definitions, the evidence rule and the four verdicts. Record `rung_now`, `rung_next` (3 for AUTOMATE, or 4 only with five accepted runs recorded at rung 3), `hours_back_per_week` and a one-line reason naming the gate and the evidence. A gate answer still unknown after one question makes the verdict "provisional", and its open question becomes a next move.
   Done when: every job has exactly one verdict (DELETE, HAND-RUN FIRST, KEEP BY HAND or AUTOMATE) and all five fields filled.

6. Rank the jobs. DELETE first, because those hours come back with nothing to build. Then AUTOMATE by hours back. Then HAND-RUN FIRST by hours a week. KEEP BY HAND last. Within each verdict, provisional jobs rank after unconditional ones. If only part of a job can go (a meeting cut from two hours to thirty minutes), the verdict is still DELETE for that part: say so in the reason and count only those hours back.
   Done when: the list is in that order and the total hours back a week equals the sum of the rows.

7. Draft one agent for each of the top AUTOMATE jobs (*default*: the top three, fewer if fewer qualify). Name each as a company role a new hire would recognise ("Enquiry Reply Clerk", "Quote Prep Assistant"). Fill role, job, trigger (a person starts it, since it starts on rung 3), tools, what a person approves, a success number and a monthly cost cap (*default*: $25 a month).
   Done when: every agent has all seven fields, and every outward action it touches (send, post, pay, book, delete) is listed under `person_approves`.

8. Write three to five next moves. Deletions come first. Each move is one action with an owner that can be done this week. If no job reached AUTOMATE, say why, and make one move the fastest way to qualify one job (for example "write down the steps of the reminder job and run it the same way five times"). Name the one number most worth measuring.
   Done when: the first move needs nothing built, and "Measure first" names one number.

9. Write `automation-map/automation-map.json` exactly to `references/automation-map-schema.md`, and `automation-map/automation-map.md` in the reply shape below. Parse the JSON to check it, and check every verdict, rung and required field against the schema.
   Done when: the JSON parses, matches the schema, and every number in it matches the markdown file.
   Then render the one-page version: `python3 <this skill's folder>/scripts/render_map.py automation-map/automation-map.json` writes `automation-map/automation-map.html`. If Python is missing or the render fails, skip it and say so.

10. Show the map and offer three next steps: AUTOMATE LAST to design the top agents (stage 2, the blueprint), AUTOMATE LAST to build the first one (stage 3), and WEEKLY CADENCE to keep it moving each week. Wait for the owner to pick.
    Done when: the owner has the map and one clear next step.

## Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Automating the mess | An AUTOMATE verdict on a job nobody would pay for | Delete it first; the hours come back for free |
| A guess dressed as data | Hours with no source and `"estimate": false` | Ask once, or estimate and label it |
| Tool first | "We need an AI for this" before the job is listed | List the job, then run the gate |
| Too many agents | More than three agents on a first map | Build the top three; the rest wait for the weekly cadence |
| Nobody holding the pen | An agent that sends, pays or posts with no named approver | Put every outward action under `person_approves` |

## Reply shape (whole business)

```
## AUTOMATION MAP: <business> · <YYYY-MM-DD>
Jobs: <n> · Hours a week: <n> · Hours back a week if you act: <n> (<n> from stopping, <n> from agents)
Core work (not audited): <core_work> · Hours not listed: <n or unknown>

## STOP DOING (DELETE)
| Job | Owner | Hours/week | Why it can go |

## TURN INTO AGENTS (AUTOMATE)
| Rank | Agent role | Job | Rung now → next | Hours back/week | A person approves |

## RUN BY HAND FIRST (HAND-RUN FIRST)
| Job | Owner | Accepted runs so far | Ready signal |

## KEEP BY HAND
| Job | Owner | Why |

## NEXT MOVES
1. <action> · <owner> · this week

Estimates: <which numbers are estimates, and how to measure them>
Measure first: <the one number most worth measuring, and how>
Files: automation-map/automation-map.md · automation-map/automation-map.json · automation-map/automation-map.html

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Header:** hours back counts only DELETE and AUTOMATE rows.
- **Ready signal:** for HAND-RUN FIRST, *default* five accepted runs in a row with the same steps.
- **Estimates:** every row with `"estimate": true`, and the measurement that would replace it.
- **No AUTOMATE job:** the TURN INTO AGENTS section says why none qualified, and the next moves include the fastest way to qualify one.
- **Status:** `DONE` when both files are written and checked; `DONE_WITH_CONCERNS` when rows marked estimate hold more than half of the listed hours, when no job reached AUTOMATE, or when any verdict is provisional; `NEEDS_CONTEXT` when the owner has not named any recurring job yet; `BLOCKED` when the files cannot be written.

## One process

When the request names one process ("run the algorithm on our onboarding", "audit this process", an SOP handed over with "make this better"), skip the interview and the map. Run the five step files in order on that process, carrying one frame (goal, customer, today's number, stretch number) through all five:

1. `references/question-every-requirement.md`: frame it and trace every requirement.
2. `references/delete-every-step.md`: the before map, paid or unpaid, delete, fold or hide.
3. `references/simplify-and-optimize.md`: the after map and the counts.
4. `references/accelerate-cycle-time.md`: the clock, the pile and one fix. Skip it, and say so, if no timestamps or estimate can be had; that makes the Status `DONE_WITH_CONCERNS`.
5. `references/automate-last.md`, stage 1 in quick mode, on each step of the after map that repeats.

If the after map still cannot reach the stretch number by any tuning, say so in one line and offer RADICAL RETHINK. Reply in this shape (each part follows the rules of its step file):

```
## RUN THE ALGORITHM: <process>
Goal: <sentence> · Customer: <who> · Now: <number> · Stretch: <number>

## THE BIGGEST CUT
<the one step or rule whose removal moves the number most, with the number>

## REQUIREMENTS TRACED
| Requirement | Source | Class | Keep / change / delete | Evidence |

## BEFORE → AFTER
| # | Step | Owner | Minutes | Customer pays? | Action (keep / delete / fold / hide) |
Steps: <n> → <n> · Customer steps: <n> → <n> · Owner touches: <n> → <n> · Touch time: <n> → <n>

## AFTER MAP
1. <step> · <owner> · <minutes>
Good looks like: <one sentence> · Statuses: <fixed list>

## SPEED
Clock: <start> → <stop> · Cycle: <median> (worst <n>) · Touch: <n> · Pile: <where, count> · Fix: <one change> · Target this week: <n>

## AUTOMATION VERDICTS
| Step | Verdict | Rung now → next | Gate that decided it | Evidence (recorded / owner-reported) |

## WHAT WOULD SHARPEN THIS
<the one measurement that would most change the result>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Status:** `DONE_WITH_CONCERNS` when the step list came from documents only and nobody who does the work confirmed it, when the speed part was skipped or estimated, or when any verdict is provisional; `NEEDS_CONTEXT` when no process has been named.
