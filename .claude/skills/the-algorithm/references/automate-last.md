# AUTOMATE LAST (step 5)

Open this when Phase 0 picks AUTOMATE LAST, at step 5 of RUN THE ALGORITHM (stage 1 in quick mode), or when WEEKLY CADENCE re-gates a job. Automation comes last because a job earns it only after it has been questioned, cut, simplified and sped up. Three stages, in order:

1. **The gate:** one verdict per job (DELETE, HAND-RUN FIRST, KEEP BY HAND or AUTOMATE) on a four-rung ladder.
2. **The blueprint:** an AUTOMATE job written up as a company role, the way you would brief a new hire.
3. **The build:** the agent made as a Claude Code skill or subagent, tested on three real inputs.

## Which stage to start at

| Folder state and request | Start at |
|---|---|
| A job, an idea for an agent, "should I automate this", "can AI do this", or an automation that already exists (running, paused or half-built) | Stage 1 |
| "is this agent ready to switch on", "move this up a rung", or new accepted runs in `agents/<role-slug>/runs.md` | Stage 1 (re-gate for the next rung) |
| An AUTOMATE verdict on record (in `automation-map/automation-map.json` or a stage 1 reply) and no `agents/<role-slug>/BLUEPRINT.md`; "design the agent", "spec an agent for" | Stage 2 |
| An `agents/<role-slug>/BLUEPRINT.md`; "build the agent", "make this blueprint real", "turn this into a skill" | Stage 3 |

Run one stage per turn unless the user asked for the whole path. After each stage, show its reply and offer the next stage; wait for the user to pick.

## Shared definitions

- **The customer:** whoever the job's output is finally for. For an internal job, the person it serves, and through them the paying customer.
- **A run:** one real pass from input to output, with the result written down as accepted, edited or rejected.
- **An accepted run:** the person responsible used the output as it was.
- **Today's rung:** the highest rung that has produced accepted results repeatedly, not the highest thing that was built. A scheduled bot that has never produced an accepted result sits on rung 1.
- **Enough runs** (*default*, ours): five accepted runs in a row with the same steps.
- **Evidence:** a written record of runs (sent folder, log, spreadsheet, order or ticket history) is the strongest evidence. At audit time the owner's own account also counts, but only when both hold: the owner, or the person doing the job, can list every step, input, decision and output without guessing; and they say the job has been done the same way at least five times. Write "owner-reported" in the reason. A record outranks an account. An account that fails either test counts as zero.
- **Owner-reported is enough for rung 3, never for rung 4.** Rung 4 needs five accepted runs in a row recorded at rung 3. If the latest of them is more than 30 days old (*default*), do one fresh run before trusting the count.

## The ladder

| Rung | What it is | Example (a clinic's enquiry replies) |
|---|---|---|
| 1 By hand | A person does the job | Front desk types each reply |
| 2 Written steps | A checklist, a saved prompt, or a blueprint a person follows | A written reply guide the front desk works from |
| 3 A skill you trigger | A Claude Code skill or subagent; a person starts every run and checks every result | Front desk runs it on the inbox and approves each draft |
| 4 An agent that runs on its own | Runs on a schedule or a trigger, logs every run, a person approves anything outward | Runs every hour, leaves drafts, front desk approves |

What AUTOMATE means here:
- **At audit time, AUTOMATE moves a job to rung 3 at most.** Stage 2 writes the steps down (the rung 2 artifact) and stage 3 builds rung 3. A job on rung 1 passes through rung 2 on the way; nothing jumps to rung 4.
- **Rung 4 is a separate step:** five accepted runs in a row recorded at rung 3 (inside 30 days, as above), then a fresh stage 1 gate, then the user's yes.

## Shared rules

- **Client data check.** Before any job that touches client, patient, staff or payment data gets AUTOMATE, ask whether that data may be processed by the AI service the agent will actually run on (name it) under the business's own rules and the law that applies (health and financial records often have stricter rules). If the answer is no or unknown, the verdict is provisional and the check is its open question.
- Deleting beats automating. Never automate a step that should not exist.
- Numbers marked *default* are our starting values. The user may change them.

## Shared safety

- Stage 1 returns verdicts. It never builds, schedules, switches on, pauses or removes an automation itself. For an existing automation it recommends; the user acts, or says yes first.
- Evidence is read read-only: sent folders, output folders, logs, spreadsheets, ticket history, version history. Nothing is sent, posted, paid, booked or deleted.
- Stage 2 writes files only: `agents/<role-slug>/BLUEPRINT.md` and, if it exists, the matching entry in `automation-map/automation-map.json`. It builds nothing, connects nothing, sends nothing and schedules nothing.
- The agent stage 3 builds drafts; it does not act. Every outward action (send, post, publish, pay, book, cancel, delete, schedule) stops at a draft and waits for the user's explicit yes. Write this into the agent itself.
- During tests, nothing goes out. Outward actions are shown as drafts in the reply.
- Keys are named, never written. Blueprints and agents list the environment variable name (for example `EMAIL_API_KEY`); the user puts the value in their own `.env`. Keys and passwords are never printed, never written into the agent file and never written into the logs.
- Before the first run, check that `.env` exists and is listed in `.gitignore`. If not, tell the user how to add it; do not read or show its contents.
- Never overwrite an existing skill or subagent with the same name without the user's yes.
- Scheduling is never done without the user's explicit yes, given after they have seen the exact schedule and command.

---

## Stage 1: the gate

Give each job one verdict: DELETE, HAND-RUN FIRST, KEEP BY HAND or AUTOMATE. A job earns automation by being needed, simple, run by hand until every move is known, stable and worth it, with a person still holding every judgement call and outward action. An AUTOMATE verdict takes a job to rung 3 at most, a skill a person triggers. Running on its own (rung 4) is earned later, from recorded runs.

### Rules

- If a gate answer is unknown, ask the owner once, or check the tool read-only if it is in reach. If it is still unknown, decide on the other gates, write "provisional" in the reason, and list the open question as a blocker (for example "check whether the booking system already sends reminders").
- One verdict per job. A bot that does three jobs gets three verdicts, then an overall verdict: the most cautious of them, plus which jobs may go ahead alone.
- When two sources disagree on what may happen without a person, the stricter rule wins until the owner settles it. List the conflict under blockers.
- When the owner's attention is the bottleneck, design the hand-run to cost them least: batch the runs, give them one decision with options instead of a draft to read, or have a delegate run it and show them only accepted results.

### Steps

1. Name the job or jobs and their owner. Split a bot or workflow into its separate jobs.
   Done when: each job is one line with an owner.

2. Find today's rung. Look for records of runs and write down where you looked, even when you found nothing. Count accepted runs in a row with the same steps. With no record, ask the owner or the person doing the job to walk through every step, input, decision and output, and how many times it has been done that way.
   Done when: each job has a rung, a run count marked "recorded" or "owner-reported", and the places checked.

3. Ask the six gate questions in order, with evidence for each answer. Stop at the first failure; it sets the verdict.
   1. **Should it exist?** Would the customer pay for it, or does law or safety require it? Paid-for work includes delivering what the customer bought, work that wins or keeps customers (marketing, sales, follow-up) and work the team needs in order to deliver. Internal coordination (reports, meetings, status updates) passes only if it changes a decision someone makes. Is someone or something already doing it? No → **DELETE** (name who keeps it, if anyone).
   2. **Is it short and simple?** The steps fit a numbered list that does not change between runs, results go into a fixed set of statuses, and the time per run is known. No → **HAND-RUN FIRST**, and simplify with DELETE EVERY STEP and SIMPLIFY AND OPTIMIZE.
   3. **Has it been run enough?** For rung 3: five accepted runs in a row the same way, recorded or owner-reported as defined above. For rung 4: five accepted runs in a row recorded at rung 3. No → **HAND-RUN FIRST**.
   4. **Is it stable?** The last five runs used the same steps and the same inputs. No → **HAND-RUN FIRST**.
   5. **Is it worth it?** Work piles up at this step, or it repeats faster than people keep up, or a person doing it adds nothing the customer values. If work waits after this step (for example at the person who reviews it), automating it only grows that pile. No → **KEEP BY HAND**.
   6. **Is the human part named and kept?** Every judgement call and every outward action (send, post, publish, pay, book, delete, schedule) stays with a named person. No → fix the design; the verdict is **HAND-RUN FIRST** until it passes.
   All six pass → **AUTOMATE**. The next rung is 3, or 4 only when the job is on rung 3 with five recorded accepted runs in a row.
   Done when: every job has six answers (or stops at its first failure) and one verdict.

4. Fill the section that matches each verdict (see the reply shape). For an automation that already exists: DELETE means recommend removing it; HAND-RUN FIRST means recommend switching it off and running the job by hand; KEEP BY HAND means recommend switching it off; AUTOMATE means switch on only the named piece, after the user's yes, and read its first run by hand.
   Done when: every verdict has its section filled.

5. List blockers: accounts, access, keys the user must add to their own `.env`, sign-offs, conflicting rules and the date to re-check.
   Done when: blockers are listed, or the reply says "none".

### Quick mode

When RUN THE ALGORITHM calls the gate, give one line per job: verdict, rung now → next, the gate that decided it, and the reason in one sentence that names the evidence ("recorded" or "owner-reported") and says "provisional" if a gate answer is still unknown. Skip the per-job tables.

### Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Built means ready | "The bot exists, so it is on rung 4" | Today's rung is what produced accepted results |
| Skipping to rung 4 | Rung 1 straight to an agent that runs alone | Rung 3 first; rung 4 only after five recorded accepted runs there |
| Trusting a vague memory | "We have done it loads of times", but nobody can list the steps | Owner-reported counts only with every step, input, decision and output named and five runs the same way |
| Growing the review pile | Automating drafts that already wait days for review | Fix the review first, or keep by hand |
| The silent send | An agent that sends or pays with no named approver | Keep every outward action with a person |

### Reply shape

```
## AUTOMATE LAST, THE GATE: <what is being judged>
Jobs: <n> · Overall verdict: <most cautious> · May go ahead now: <jobs, or none>

### Job: <name> · Owner: <who>
VERDICT: <DELETE | HAND-RUN FIRST | KEEP BY HAND | AUTOMATE> <provisional, if a gate is unknown> · Rung: <now> → <next or none>
| Gate | Answer | Evidence |
| 1 Should it exist | | |
| 2 Short and simple | | |
| 3 Runs (accepted in a row) | | |
| 4 Stable | | |
| 5 Worth it (where is the pile?) | | |
| 6 Human part kept | | |

IF DELETE: what to stop · who keeps it · who needs to know
IF HAND-RUN FIRST: who runs it · what to record each run (fixed statuses) · ready signal · how to keep the owner's time low
IF KEEP BY HAND: why · what would change the verdict
IF AUTOMATE: the exact piece · the rung (3, or 4 only with recorded rung 3 runs) · evidence (recorded or owner-reported) · what stays with a person · how it reports · how to switch it off · first run read by hand

Blockers: <list or none> · Re-check: <date>

(repeat per job)

## WHAT WOULD SHARPEN THIS
<the count, log or decision that would change a verdict>

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Ready signal:** *default* five accepted runs in a row with the same steps.
- **Next:** stage 2 for an AUTOMATE verdict; DELETE EVERY STEP for a DELETE or a "not simple yet"; WEEKLY CADENCE to track the hand-runs.
- **Status:** `DONE_WITH_CONCERNS` when any verdict is provisional; `NEEDS_CONTEXT` when the job or its owner is unclear.

---

## Stage 2: the blueprint

Write the job description for one agent the way you would for a new hire: a role title, the one job, what starts it, what it may touch, the steps, what it must hand to a person, how its work is judged, what it may spend, and how to switch it off. A blueprint is finished when a builder could make the agent from it without asking a question. On the ladder it is the rung 2 artifact: the written steps. Stage 3 turns it into rung 3.

Handed: `automation-map/automation-map.json` from RUN THE ALGORITHM, or one job with an AUTOMATE verdict from stage 1. The after map from SIMPLIFY AND OPTIMIZE, if there is one, supplies the steps.

### Rules

- One agent, one job. If the job splits into two, write two blueprints.
- Name the agent as a company role a new hire would recognise: "Inbox Triage Clerk", "Quote Prep Assistant", "Invoice Follow-up Clerk". The slug is the role in lowercase with hyphens: `inbox-triage-clerk`.
- Give the least access that does the job: read before write, drafts before sends, one folder before a whole drive, one label before a whole inbox.
- Every outward action (send, post, publish, pay, book, cancel, delete, schedule) goes under "A person approves". So does every judgement call the owner named in the interview.
- Test inputs are real examples from the user's work. Never invent them. Remove names, emails, phone numbers and card details before writing them into the file.

### Steps

1. Read the map or the job. Confirm the verdict is AUTOMATE. If the map has no AUTOMATE job, or this job has another verdict, stop and reply in the BLOCKED form: name the closest candidate (the job that passed the most gates; on a tie, the most hours), the gate it failed, and the next step. Usually that is to log runs with WEEKLY CADENCE, or to write the steps down by hand and run the job the same way five times, then re-run stage 1.
   Done when: the job has an AUTOMATE verdict on record, or the BLOCKED reply names the candidate, the gate and the next step.

2. Name the role and write the job in one sentence: a verb, what it works on, who it is for, and what done looks like.
   Done when: the role title, the slug and a one-sentence job exist.

3. Write the trigger and the inputs. The trigger matches the next rung. Rung 3: a person types a command to start it (for example the skill's name) every run, and checks every result. Rung 4: a schedule or an event starts it, allowed only after five accepted runs in a row recorded at rung 3, a fresh stage 1 gate and the user's yes. Most blueprints are for rung 3. For each input, say where it comes from and its format.
   Done when: the trigger names its rung, and every input has a source.

4. List the tools and access, least access first, with the environment variable name for any key. Write the numbered steps, taken from the SIMPLIFY AND OPTIMIZE after map where one exists. Each step ends in a fixed status (for example `drafted`, `needs-person`, `skipped`, `failed`).
   Done when: every step uses only tools on the list, and every step has a status.

5. Write what a person approves, the success number and the cost cap. The success number has a baseline, a target and a time window. The cost cap is a monthly limit (*default*: $25 a month), with what happens when it is hit: stop and report.
   Done when: every outward action appears under approvals, the success number has all three parts, and the cap has a stop rule.

6. Write the logs and the off switch. Logs: one line per run in `agents/<role-slug>/runs.md` (*default*), with the date, the input, the result and one status from `accepted`, `edited`, `rejected`, `failed`. Off switch: the one action that stops it, and what happens to work in progress.
   Done when: a stranger could find the last run and stop the agent in one step.

7. Write the test plan. Ask the user for three real inputs: two normal and one awkward (an angry customer, a missing detail, an unusual request). For each, write the expected result and the pass condition. If the user has none to hand, still write BLUEPRINT.md with this section marked "Awaiting three test inputs", and end with Status `NEEDS_CONTEXT`.
   Done when: three real inputs, each with an expected result and a pass condition.

8. Recommend the build form using the build rule in stage 3: a fixed procedure a person triggers becomes a skill; a judgement or review role becomes a subagent. Fill `references/blueprint-template.md` and write it to `agents/<role-slug>/BLUEPRINT.md`. If `automation-map/automation-map.json` exists, update the matching agent entry so both files agree, and replace any next move that asks for this blueprint with the build step.
   Done when: the file exists, no template section is empty, and the map entry (if any) matches it.

### Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| The do-everything agent | "Handles all admin" | One job per agent |
| Full access | Write access to the whole inbox or drive | Read first, drafts only, the narrowest folder or label |
| Made-up tests | Test inputs written by the model | Three real inputs from the user's work |
| No off switch | Nobody can say how to stop it | One action that stops it, written down |
| A vague goal | "Saves time" | A number with a baseline, a target and a window |

### Reply shape

```
## AUTOMATE LAST, THE BLUEPRINT: <Role title> (<role-slug>)
Job: <one sentence>
Rung: <now> → <next, usually 1 or 2 → 3> · Trigger: <what starts it> · Build as: <skill | subagent> because <one line>

## ACCESS
<tool> · <access level> · <env variable name, if a key is needed>

## A PERSON APPROVES
<every outward action and judgement call>

## SUCCESS AND COST
Success: <number: baseline → target, window> · Cost cap: <monthly limit> · When hit: stop and report

## TEST PLAN
| # | Real input (anonymised) | Expected result | Pass if |

File: agents/<role-slug>/BLUEPRINT.md

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

BLOCKED form, when there is no AUTOMATE job:

```
## AUTOMATE LAST, THE BLUEPRINT: BLOCKED
No job has an AUTOMATE verdict yet.
Closest candidate: <job> · Failed gate: <number and name> · Why: <one line>
Next step: <log runs with WEEKLY CADENCE | write the steps down and run it the same way five times>, then re-run the AUTOMATE LAST gate
Status: BLOCKED
```

- **Next:** usually "Run AUTOMATE LAST stage 3 on agents/<role-slug>/BLUEPRINT.md".
- **Status:** `BLOCKED` when the job has no AUTOMATE verdict; `NEEDS_CONTEXT` when there are fewer than three real test inputs; `DONE_WITH_CONCERNS` when a tool's access level could not be confirmed, or when the verdict is provisional.

---

## Stage 3: the build

Build one agent from `agents/<role-slug>/BLUEPRINT.md`, run it on the blueprint's three real test inputs, and fix it until the user accepts all three. A built agent is rung 3: a person starts every run and checks every result. It runs on its own only after five accepted runs in a row recorded at rung 3, a fresh stage 1 gate and the user's yes.

### The build rule

- **A procedure a person triggers becomes a skill** at `.claude/skills/<name>/SKILL.md`. The steps are fixed, a person starts it, and it produces drafts or files.
- **A judgement or review role becomes a subagent** at `.claude/agents/<name>.md`. It reads work, decides, sorts or reviews, and reports back.
- If both fit, build a skill. It is easier to watch. State the reason in one line.

### Rules

- An AUTOMATE verdict may rest on owner-reported evidence: the owner listed every step, input, decision and output, and has done the job the same way at least five times. That is enough to build rung 3. It is never enough to schedule; rung 4 needs runs recorded in `runs.md`.
- Build one agent per run, exactly as the blueprint says. If the blueprint is missing a section, stop and route back to stage 2 instead of guessing.
- Give the agent only the tools the blueprint lists. A subagent gets a `tools:` line with nothing extra.
- The user judges every test result as `accepted`, `edited` or `rejected`. You do not mark your own work accepted.
- Fix a failure in the build, never in the test input.

### Steps

1. Read the blueprint. Check every section is filled, the three test inputs are real, and the access list names environment variables, not values.
   Done when: every section is filled, or the reply routes back to stage 2 with Status `NEEDS_CONTEXT` and names the missing section.

2. Choose the form by the build rule and pick the name (the role slug). Check `.claude/skills/` and `.claude/agents/` in the user's project for the same name.
   Done when: the form, the path and the reason are written down, and there is no name clash (or the user said yes to replacing it).

3. Write the agent from `references/skill-template.md` or `references/subagent-template.md`. Copy the job, trigger, steps, statuses, approvals, cost cap, logs and off switch from the blueprint. Keep the safety block in the template word for word.
   Done when: the file exists, every blueprint step is in it, and the safety block is present.

4. Check the keys and the log. Confirm each environment variable the agent needs is named in `.env` (check the name only, never the value) and that `.env` is in `.gitignore`. Create `agents/<role-slug>/runs.md` with a header row if it does not exist.
   Done when: every needed variable name is present or listed as a blocker, and the log file exists.

5. Run the agent on the three test inputs, the way it will be used: for a skill, follow its SKILL.md on the input; for a subagent, call it with the input. Show each result in full, with every outward action as a draft. Ask the user to judge each one: `accepted`, `edited` or `rejected`. Log each run in `runs.md`.
   Done when: three runs are logged, each with the user's verdict.

6. Fix the gaps. For each `edited` or `rejected` run, name what went wrong, change the agent file, and run that input again. *Default*: up to three rounds of fixes. If it still fails, stop and say whether the problem is in the build or the blueprint.
   Done when: all three inputs are `accepted`, or the reply names the gap and stops with Status `DONE_WITH_CONCERNS` or `BLOCKED`.

7. Hand it over. Tell the user how to run it by hand and how to switch it off. Then state the path to rung 4: run it by hand on real work until the log shows five accepted runs in a row recorded at rung 3 (*default*; the three tests count; if the latest is more than 30 days old, do one fresh run), then re-run the stage 1 gate. Only then offer to schedule it, showing the exact schedule and command, and do nothing until the user says yes.
   Done when: the user knows how to run it, how to stop it, and how many more accepted runs it needs before scheduling is on the table.

### Anti-patterns

| Name | The tell | Do instead |
|---|---|---|
| Building past the blueprint | Extra steps or tools the blueprint never named | Build exactly what it says; change the blueprint first |
| Grading your own homework | Results marked accepted with no user verdict | The user judges every run |
| Fixing the test | A test input edited until it passes | Change the agent, keep the input |
| A key in the file | An API key or password pasted into the agent or the log | Name the variable; the value lives in `.env` |
| Scheduling on day one | A schedule offered after three tests | Five accepted runs in a row, a new gate, then the user's yes |

### Reply shape

```
## AUTOMATE LAST, AGENT BUILT: <Role title>
Form: <skill | subagent> · Path: <.claude/skills/<name>/SKILL.md | .claude/agents/<name>.md> · Why: <one line>
Rung: 3 (a person triggers it) · Log: agents/<role-slug>/runs.md

## TEST RESULTS
| # | Input | Result (summary) | User verdict | Fix made |

## HOW TO USE IT
Run it: <exact command or phrase> · Switch it off: <one action> · Keys needed in your .env: <variable names, or none>

## PATH TO RUNNING ON ITS OWN
Accepted runs in a row: <n> of 5 (default) · Then: re-run the AUTOMATE LAST gate · Then: schedule only with your yes

Next: <one action>
Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT
```

- **Next:** usually WEEKLY CADENCE, which counts the agent's accepted runs.
- **Status:** `DONE` when all three tests are accepted; `DONE_WITH_CONCERNS` when one stays edited after the fix rounds; `BLOCKED` when a needed key or account is missing; `NEEDS_CONTEXT` when the blueprint is incomplete.
