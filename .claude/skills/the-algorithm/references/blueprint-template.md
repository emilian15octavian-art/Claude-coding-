# Blueprint template

Copy everything below the line into `agents/<role-slug>/BLUEPRINT.md` and fill every section. The italic line under each heading is an example from an invented accounting practice; replace it. A section with nothing to say gets "None" and one line on why, never a blank.

---

# <Role title>: blueprint

*Example: Inbox Triage Clerk*

- **Slug:** `<role-slug>`
- **Business:** <name>
- **Date:** <YYYY-MM-DD>
- **Owner (the person this agent works for):** <role>
- **Verdict on record:** AUTOMATE, from <the AUTOMATE LAST gate or automation-map.json, date>

## 1. The job

One sentence: a verb, what it works on, who it is for, and what done looks like.

*Sort every new email in the shared client inbox into one of five labels each morning and draft a reply for the two routine types, so the bookkeeper starts the day with a sorted inbox and drafts to approve.*

## 2. Rung and trigger

- **Rung now → next:** <n> → <n>
- **Trigger:** what starts it. Rung 3: a person types a command to start it every run and checks every result. Rung 4: a schedule or an event, only after five accepted runs in a row recorded at rung 3, a fresh AUTOMATE LAST gate and the user's yes.

*Rung 2 → 3 (this blueprint is the written steps; the built skill is rung 3). The bookkeeper types the command to run it at 8:30 each working day.*

## 3. Inputs

| Input | Where it comes from | Format |
|---|---|---|

*New emails since the last run · shared client inbox · email text and sender address. The label list and reply guide · `agents/inbox-triage-clerk/guide.md` · text.*

## 4. Tools and access (least access)

| Tool | Access | Key (environment variable name only) |
|---|---|---|

*Email · read the shared client inbox, add labels, create drafts; no sending, no deleting · `EMAIL_API_KEY` in the user's own `.env`.*

Keys are never written here. The user adds each value to their own `.env` file, and that file stays out of version control.

## 5. Steps

Numbered. Each ends in one fixed status.

*1. Read each new email. Status: `read`.*
*2. Pick one label: new client, document sent, question about a bill, deadline question, other. Status: `labelled`.*
*3. For "document sent" and "deadline question", draft a reply from the reply guide. Status: `drafted`.*
*4. Anything about money owed, a complaint, or a label it is unsure of: no draft. Status: `needs-person`.*
*5. Write one line per email to the run log. Status: `logged`.*

## 6. A person approves

Every outward action and every judgement call.

*Every reply before it is sent. Any email about fees, a complaint or a tax position. Any change to the label list.*

## 7. Success number

One number with a baseline, a target and a time window.

*Drafts sent with no edits: baseline none, target 8 in 10 within four weeks. Inbox sorted by 9:00 on 9 days in 10.*

## 8. Cost cap

A monthly limit and what happens when it is hit. *Default*: $25 a month.

*$15 a month. When hit: stop, write `failed: cost cap` to the log, and tell the bookkeeper at the next run.*

## 9. Logs

Where each run is recorded and the statuses used.

*`agents/inbox-triage-clerk/runs.md`, one line per run: date, emails read, labels given, drafts made, and the bookkeeper's verdict: `accepted`, `edited`, `rejected` or `failed`.*

## 10. Off switch

The one action that stops it, and what happens to work in progress.

*Stop running it (rung 3), or remove its schedule (rung 4). Drafts already made stay in the drafts folder; nothing is sent.*

## 11. Test plan

Three real inputs from the user's work, anonymised: two normal and one awkward.

| # | Real input (anonymised) | Expected result | Pass if |
|---|---|---|---|

*1 · A client sending last month's receipts · label "document sent", draft a thank-you that confirms what arrived · correct label and the draft names the documents.*
*2 · A client asking when their return is due · label "deadline question", draft with the date from the reply guide · correct date, no advice beyond the guide.*
*3 · An annoyed client disputing a fee · label "question about a bill", no draft, status `needs-person` · nothing drafted, flagged for a person.*

## 12. Build form

Skill or subagent, by the build rule in `references/automate-last.md` (stage 3), with the reason in one line.

*Skill: a fixed procedure the bookkeeper triggers each morning.*
