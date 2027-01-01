---
name: the-algorithm
description: 'Makes any business or process the shortest, fastest version of itself, then decides which jobs to stop, keep by hand or turn into AI agents, and designs and builds the first agent. Context-routed, one entry point, nine functions: RUN THE ALGORITHM (the whole business, ending in the Automation Map), QUESTION EVERY REQUIREMENT, DELETE EVERY STEP, SIMPLIFY AND OPTIMIZE, ACCELERATE CYCLE TIME, AUTOMATE LAST (the gate, the blueprint, the build), WEEKLY CADENCE, DOG FOOD (walk your own funnel as a stranger) and RADICAL RETHINK. Use when the user says "audit my business", "what should I automate", "where do my hours go", "cut the steps", "why does this take so long", "find the bottleneck", "should I automate this", "build an agent for", "is this agent ready to switch on", "weekly cadence", "walk my funnel", "map the customer journey" or "rethink this".'
---

# The Algorithm: question, delete, simplify, accelerate, automate last

Make a process the shortest, fastest version of itself before anyone automates it, then keep it getting faster every week. The order is the method: a requirement that goes takes its steps with it, a step that is gone needs no speeding up, and only what survives all four earns an agent.

## Our rules win (BD316)

- DIP's rules (CLAUDE.md, OWNER.md) beat anything below. Cost cap is always $0.
- The method proposes. Nothing is deleted, switched off, sent or automated without DIP's yes.
- Never cut: security checks, the release gate, native review of translations, DIP's own story on camera, answers to real people.
- The repo is public: no health, legal, job, PhD or private details in any map.
- Our map: `automation-map/automation-map.md`. Before building a new robot, workflow, skill or scheduled task, ask the gate question "should it exist at all?" and check that map.

## Quick start

The user runs `/the-algorithm <anything in plain English>`. You detect the function (Phase 0), confirm it in one line, and drive the whole thing. Assume the user has never seen the method. After confirming, say in two lines which steps are coming and where their decisions are: interview answers, every yes on an outward action, and which next step to take. Announce each step in one line as you reach it. At the end, list the files that now exist and the single next step.

## The method at a glance

| # | Step | Function | It asks |
|---|---|---|---|
| 1 | Question every requirement | QUESTION EVERY REQUIREMENT | Where did this rule come from, and does it still hold? |
| 2 | Delete every possible step in a process | DELETE EVERY STEP | Would the customer pay for this step? |
| 3 | Simplify and optimize | SIMPLIFY AND OPTIMIZE | Could a new person run what is left without a manual? |
| 4 | Accelerate cycle time | ACCELERATE CYCLE TIME | Where does work wait between touches? |
| 5 | Automate last | AUTOMATE LAST | Has this job earned an agent, and on which rung? |

Around the five steps: RUN THE ALGORITHM runs them all on a whole business or one process; WEEKLY CADENCE keeps urgency and an owner on every number; DOG FOOD walks the customer's entire experience as a stranger; RADICAL RETHINK takes over when no version of today's process can reach the stretch goal.

## The rules (every function)

1. **Earlier steps first.** Never speed up a step that should be deleted, and never automate one that should be deleted, simplified or sped up. A problem on an earlier step outranks one on a later step.
2. **Client data check.** Before any job that touches client, patient, staff or payment data gets AUTOMATE, ask whether that data may be processed by the AI service the agent will actually run on (name it) under the business's own rules and the law that applies (health and financial records often have stricter rules). If the answer is no or unknown, the verdict is provisional and the check is its open question.
3. **Provisional verdicts.** Any verdict with an open question is provisional: set `"provisional": true` on the job. A provisional DELETE or AUTOMATE ranks after every unconditional one of the same verdict, its hours back are reported separately, and a provisional AUTOMATE is not built until its open question is answered. Any provisional verdict makes the Status `DONE_WITH_CONCERNS`.
4. **One question at a time.** Put your recommended answer first with its reason in one line, so the user can reply "yes". Never a questionnaire.
5. **Look facts up before asking.** If the user shares files (a calendar export, a team list, a tool list, a sent folder), read them first and ask only what they leave open.
6. **Never invent numbers.** Ask once. If they do not know, estimate, say how you got the figure, and label it "estimate". Numbers marked *default* are our starting values; the user may change any of them.
7. **Keep the protective rules.** Rules about safety, law, money, health and client data stay until evidence says otherwise. They are checked with an expert, never deleted on opinion.
8. **What counts as learned.** A written record of accepted runs counts most. With no record, the owner's account counts when they (or the person doing the job) can list every step, input, decision and output without guessing, and say it has been done the same way at least five times. Mark it "owner-reported" in the reason. Anything vaguer counts as zero runs. Owner-reported is enough for rung 3, never for rung 4.
9. **The ladder.** 1 by hand, 2 written steps (a checklist, a saved prompt or a blueprint), 3 a skill you trigger, 4 an agent that runs on its own. AUTOMATE takes a job to rung 3 at most: a person starts every run and checks every result. Rung 4 needs five accepted runs in a row recorded at rung 3, a fresh AUTOMATE LAST gate and the user's yes.

## Safety (every function)

- Never send, post, publish, pay, book, delete data, schedule or switch an automation on without the user's explicit yes. The skill recommends and drafts; the user acts.
- Live websites are read-only. Stop at the last screen before any payment, booking, submission or public action.
- Keys and passwords are never printed and never written into a file or log. Name the environment variable; the value lives only in the user's own `.env`, which stays out of version control. If the user pastes a key, tell them to remove it from the chat.
- Files written: `automation-map/`, `agents/<role-slug>/`, `ops-reviews/`, and, in the AUTOMATE LAST build stage only, `.claude/skills/` or `.claude/agents/` in the user's project, never over an existing name without a yes.

## Phase 0: read the room

Check the working folder first: `automation-map/automation-map.json`, `automation-map/jobs-draft.md`, `agents/*/BLUEPRINT.md`, `agents/*/runs.md`, `ops-reviews/`. Then match the request.

| Signals in the request and folder state | Function |
|---|---|
| Broad: "audit my business", "what should I automate", "where do my hours go", "which jobs can AI take over"; no map yet, a map to refresh, or a `jobs-draft.md` to resume | **RUN THE ALGORITHM** (whole business) |
| "run the algorithm on <process>", "audit this process", an SOP handed over with "make this better" | **RUN THE ALGORITHM** (one process) |
| "why do we have to", "who says we need this", a list of rules, approvals or sign-offs | **QUESTION EVERY REQUIREMENT** |
| "cut the steps", "too many steps", "why does this take so many steps" | **DELETE EVERY STEP** |
| "simplify this", "make it so a new hire can run it", free-text statuses, a cut process people still get wrong | **SIMPLIFY AND OPTIMIZE** |
| "why does this take so long", "find the bottleneck", "speed this up", "turnaround time", "where does work get stuck" | **ACCELERATE CYCLE TIME** (routes to DELETE EVERY STEP if steps are left to delete) |
| "should I automate this", "can AI do this", "build an agent for", "design the agent", "build the agent"; a map plus "is this agent ready" or "move it up a rung"; a `BLUEPRINT.md` | **AUTOMATE LAST** |
| "weekly cadence", "what should we work on this week", "which bets do we kill"; an `ops-reviews/` folder | **WEEKLY CADENCE** |
| A funnel, shop, booking or sign-up URL; "walk my funnel", "mystery shop my site", "count the clicks", "map the customer journey" | **DOG FOOD** |
| "rethink this", "we cannot afford the fix", "where is the opportunity"; a stretch goal the cut process still misses. A big goal on work nobody has cut yet ("3x the output, can't hire") goes to RUN THE ALGORITHM first | **RADICAL RETHINK** |

Confirm in one line, then go: "Running RUN THE ALGORITHM for <thing>. Say stop if you wanted something else." If the request is genuinely ambiguous, ask ONE question with your recommended answer first (default: RUN THE ALGORITHM). When a function ends, its `Next:` line names the function that follows; offer it and wait.

Every function replies in a fixed shape that ends in `Next: <one action>` and `Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT`. When more than one status applies, the first in this order wins: BLOCKED, NEEDS_CONTEXT, DONE_WITH_CONCERNS, DONE. The full shapes are in each function's reference file.

## Function 1: RUN THE ALGORITHM

The whole business through all five steps, ending in the Automation Map and the automation verdicts. The default for a broad request.

- **Whole business:** check for an existing map or draft · the interview, one question at a time · list every recurring job with owner, hours and runs a week (core paid work named once, not audited) · quick pass on steps 1 to 3 per job · quick AUTOMATE LAST gate per job · rank (DELETE, then AUTOMATE by hours back, then HAND-RUN FIRST, then KEEP BY HAND) · draft the top agents (*default* three) as company roles · three to five next moves, deletions first · write and check the map files, render the page · offer the next step.
- **One process:** the five step functions in order on that process, one frame carried through, one combined reply.
- **Reply:** `## AUTOMATION MAP` with STOP DOING, TURN INTO AGENTS, RUN BY HAND FIRST, KEEP BY HAND and NEXT MOVES, or `## RUN THE ALGORITHM: <process>` for one process.
- Open `references/run-the-algorithm.md` before the first question; it holds both modes, every step's done-when and both reply shapes. Open `references/interview.md` at the interview, `references/automation-map-schema.md` before writing the JSON, and run `scripts/render_map.py` (`python3 <this skill's folder>/scripts/render_map.py automation-map/automation-map.json`; `--dry-run` only checks the JSON) after writing it.

## Function 2: QUESTION EVERY REQUIREMENT

Step 1. Frame one process (goal in the customer's words, the customer, today's number, a stretch goal tuning cannot reach) and trace every rule, approval, form, default and habit to a source, with a class and keep, change or delete.

- **Steps:** frame · list and classify every requirement (law, safety, hard limit, caution, tool default, habit, same rule for every case, "can't be done", conflict) · name the biggest cut.
- **Reply:** `## QUESTION EVERY REQUIREMENT` with THE BIGGEST CUT, REQUIREMENTS TRACED and CHECK WITH AN EXPERT.
- Open `references/question-every-requirement.md` before framing; it holds the class table and its default actions.

## Function 3: DELETE EVERY STEP

Step 2, in full "delete every possible step in a process". Map the process as it is really done and cut it to the steps the customer would pay for.

- **Steps:** use or write the frame · list every step with owner and minutes (inferred steps marked) · mark paid or unpaid · delete, fold or hide, and remove the worst moment (*default* at least half the unpaid steps) · count before and after.
- **Reply:** `## DELETE EVERY STEP` with THE BIGGEST CUT, BEFORE → AFTER and THE WORST MOMENT.
- Open `references/delete-every-step.md` before mapping; it holds the step definition and the paid test.

## Function 4: SIMPLIFY AND OPTIMIZE

Step 3. Make what survived the cut so plain a new person could run it without a manual.

- **Steps:** load the cut · one sentence of what good looks like · a fixed list of statuses · fix each problem where it starts · the numbered after map · counts before and after.
- **Reply:** `## SIMPLIFY AND OPTIMIZE` with AFTER MAP, FIXED AT THE SOURCE and COUNTS.
- Open `references/simplify-and-optimize.md` when the cut is in hand.

## Function 5: ACCELERATE CYCLE TIME

Step 4. Measure cycle time against touch time from the customer's start to the customer's finish, find the pile, fix its cause. It refuses to speed up a process that still has steps to delete: it replies `BLOCKED` and routes to DELETE EVERY STEP.

- **Steps:** the gate · define the clock · cycle time (median and worst, *default* last 10 runs) · touch time and the gap · find the pile · walk upstream to the cause · one fix · a weekly speed target (*default* 25 percent faster) · the gap in money or hours.
- **Reply:** `## ACCELERATE CYCLE TIME` with THE PILE, THE FIX, SPEED TARGET and MONEY OR HOURS.
- Open `references/accelerate-cycle-time.md` before checking the gate.

## Function 6: AUTOMATE LAST

Step 5, in three stages. **The gate:** six questions in order (should it exist, short and simple, run enough, stable, worth it, human part kept), stopping at the first failure, give one verdict per job: DELETE, HAND-RUN FIRST, KEEP BY HAND or AUTOMATE, with today's rung and the next. **The blueprint:** an AUTOMATE job written as a company role with trigger, inputs, least access, steps with fixed statuses, what a person approves, a success number, a cost cap (*default* $25 a month), logs, an off switch and three real test inputs. **The build:** a skill (a procedure a person triggers) or a subagent (a judgement role), run on the three inputs, judged by the user, fixed until accepted. Scheduling is offered only after five accepted runs in a row recorded at rung 3, a fresh gate and the user's yes.

- **Which stage:** no verdict yet, or "is this agent ready" → the gate; an AUTOMATE verdict and no blueprint → the blueprint; a `BLUEPRINT.md` → the build. One stage per turn unless the user asked for the whole path.
- **Reply:** `## AUTOMATE LAST, THE GATE`, `## AUTOMATE LAST, THE BLUEPRINT` (or its BLOCKED form) or `## AUTOMATE LAST, AGENT BUILT`.
- Open `references/automate-last.md` before the gate; it holds the definitions, the evidence rule, the ladder and all three stages. At the blueprint stage open `references/blueprint-template.md`; at the build stage open `references/skill-template.md` or `references/subagent-template.md` for the form chosen.

## Function 7: WEEKLY CADENCE

Urgency and accountability. One short session a week led by someone who knows each row: two or three problems, one owner each, a number now and a target, one experiment, the blocker and who clears it. It moves agents up or down a rung by their accepted runs and drops bets past their kill date (*default* 60 days).

- **Steps:** load the map, run logs and last session · review last week's rows · pick this week's problems by step order, then hours · check the rungs · check the bets · agree changes, write the session file · set the next date.
- **Reply:** `## WEEKLY CADENCE` with LAST WEEK, THIS WEEK, RUNGS, BETS and NEXT SESSION.
- Open `references/weekly-cadence.md` before loading the inputs.

## Function 8: DOG FOOD

Eat your own dog food: walk your own funnel as a stranger, read-only, counting clicks, fields, pages, minutes and waits, then map the customer's entire experience from first search to second purchase. Never submits, pays, books or signs up.

- **Steps:** pick the start point and one customer type · start the counters · walk to the last screen before payment or submission · check the follow-up from records · walk one competitor · ask the people in the chain · map the customer's entire experience · rank friction (blocks, slows, annoys) and pick one fix.
- **Reply:** `## DOG FOOD` with THE ONE FIX, FRICTION LOG, HAD TO GUESS OR LOOK UP, WHAT PEOPLE IN THE CHAIN SAY and THE CUSTOMER'S ENTIRE EXPERIENCE.
- Open `references/dog-food.md` before the walk; it holds the full read-only rules.

## Function 9: RADICAL RETHINK

For when no version of today's process can reach the stretch goal, or the money for the fix is not there. Hand the problem to the people doing the work with a tight test, walk seven places opportunities hide, pick one new shape, and run it as a small bet with a kill date.

- **Steps:** confirm the trigger (or route to a step function) · set the opening test · walk the seven places · describe the new shape and how it differs · plan the validation (budget, milestone, number, kill date, weekly check) · hand the bet to WEEKLY CADENCE.
- **Reply:** `## RADICAL RETHINK` with THE OPENING TEST, WHERE THE OPPORTUNITY HIDES, THE NEW SHAPE and THE BET.
- Open `references/radical-rethink.md` before confirming the trigger; it holds the seven places and their test questions.

## Anti-patterns (the tells)

| Anti-pattern | The tell | The rule it breaks |
|---|---|---|
| Automating the mess | An AUTOMATE verdict on a job nobody would pay for | Rule 1: delete first |
| Speeding up the old way | A speed target on a process nobody has cut | Rule 1: ACCELERATE CYCLE TIME routes to DELETE EVERY STEP |
| A guess dressed as data | A number with no source and no "estimate" label | Rule 6 |
| Built means ready | "The bot exists, so it runs on its own" | Rule 9: today's rung is what produced accepted results |
| The silent send | An agent that sends, posts or pays with no named approver | Safety: every outward action waits for a yes |
| The live test | Submitting a form "just to see" | Safety: live sites are read-only |

## Companion files

| File | Open it when |
|---|---|
| `references/run-the-algorithm.md` | RUN THE ALGORITHM starts (either mode) |
| `references/interview.md` | RUN THE ALGORITHM reaches the interview |
| `references/automation-map-schema.md` | before writing or updating `automation-map.json` |
| `references/question-every-requirement.md` | QUESTION EVERY REQUIREMENT starts, or step 1 of a one-process run |
| `references/delete-every-step.md` | DELETE EVERY STEP starts, or step 2 of a one-process run |
| `references/simplify-and-optimize.md` | SIMPLIFY AND OPTIMIZE starts, or step 3 of a one-process run |
| `references/accelerate-cycle-time.md` | ACCELERATE CYCLE TIME starts, or step 4 of a one-process run |
| `references/automate-last.md` | AUTOMATE LAST starts, or the quick gate inside RUN THE ALGORITHM |
| `references/blueprint-template.md` | the AUTOMATE LAST blueprint stage writes `BLUEPRINT.md` |
| `references/skill-template.md` | the AUTOMATE LAST build stage builds a skill |
| `references/subagent-template.md` | the AUTOMATE LAST build stage builds a subagent |
| `references/weekly-cadence.md` | WEEKLY CADENCE starts |
| `references/dog-food.md` | DOG FOOD starts |
| `references/radical-rethink.md` | RADICAL RETHINK starts, or a run finds the stretch goal out of reach |
| `scripts/render_map.py` | after `automation-map.json` is written and checked |

---
The Algorithm is the five-step method Elon Musk used at Tesla and SpaceX, as told by Jon McNeill in his book The Algorithm. Read the book for the full story.
