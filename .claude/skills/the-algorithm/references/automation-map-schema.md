# Automation Map schema

`automation-map/automation-map.json` follows this shape exactly. AUTOMATE LAST (the blueprint and build stages) and WEEKLY CADENCE read it, so do not add, rename or drop keys. Two top-level keys are optional: `hours_not_listed` and `core_work`.

## Schema

```json
{
  "business": "string",
  "date": "YYYY-MM-DD",
  "hours_per_week_total": 0,
  "hours_not_listed": 0,
  "core_work": "string",
  "jobs": [
    {
      "name": "string",
      "owner": "string",
      "hours_per_week": 0,
      "runs_per_week": 0,
      "verdict": "DELETE | HAND-RUN FIRST | KEEP BY HAND | AUTOMATE",
      "rung_now": 1,
      "rung_next": 3,
      "hours_back_per_week": 0,
      "reason": "string",
      "estimate": false
    }
  ],
  "agents": [
    {
      "role": "string",
      "job": "string",
      "trigger": "string",
      "tools": ["string"],
      "person_approves": ["string"],
      "success_number": "string",
      "cost_cap": "string"
    }
  ],
  "next_moves": ["string"]
}
```

## Field rules

| Field | Rule |
|---|---|
| `business` | The business name the owner uses. |
| `date` | The day the map was written, `YYYY-MM-DD`. |
| `hours_per_week_total` | The sum of `hours_per_week` across all jobs, counting `null` as 0. A job several people do together counts person-hours. |
| `hours_not_listed` | Optional. The hours the team works a week minus `hours_per_week_total`: mostly the core paid work, plus anything not yet accounted for. `null` when the team's hours are unknown. |
| `core_work` | Optional. One line naming the core paid work, which is not audited as a job: "Treating patients in clinic". |
| `jobs[].name` | A verb and an object: "Answer new enquiries". |
| `jobs[].owner` | The person or role who does it today. |
| `jobs[].hours_per_week` | Hours a week. An owner's figure with no log behind it counts as an estimate (`"estimate": true`). Monthly jobs: monthly hours divided by 4. `null` when there is no basis for an estimate; then `estimate` is `true` and the reason says what to measure. |
| `jobs[].runs_per_week` | How many times it runs a week. Can be a fraction (a monthly job is 0.25). `null` when unknown; the reason says so. |
| `jobs[].provisional` | Optional, default `false`. `true` when a gate answer is still open; the reason names the open question. |
| `jobs[].verdict` | Exactly one of `DELETE`, `HAND-RUN FIRST`, `KEEP BY HAND`, `AUTOMATE`. |
| `jobs[].rung_now` | 1 to 4. The highest rung that has produced accepted results repeatedly, not the highest one built. 1 = by hand, 2 = written steps (a checklist, a saved prompt or a blueprint), 3 = a skill you trigger, 4 = an agent that runs on its own. |
| `jobs[].rung_next` | 1 to 4, or `null`. AUTOMATE: 3, or 4 only when the job is on rung 3 with five accepted runs in a row recorded there. HAND-RUN FIRST: `rung_now + 1`, reached only after the ready signal. DELETE and KEEP BY HAND: `null`. A job already on rung 4: `null`. |
| `jobs[].hours_back_per_week` | DELETE: all its hours. AUTOMATE: its hours minus the time a person still spends approving. HAND-RUN FIRST and KEEP BY HAND: 0, unless a simpler hand-run saves time now. |
| `jobs[].owner` note | Write "unknown" when the owner cannot say who does it today. |
| `jobs[].reason` | One sentence that names the gate question that decided the verdict and the evidence behind it. Write "owner-reported" when the evidence is the owner's account of the steps rather than a record, and "provisional" when a gate answer is still unknown. |
| `jobs[].estimate` | `true` if any number on the row is an estimate, not a measurement. |
| `agents[]` | One entry per AUTOMATE job chosen for an agent (*default*: the top three). |
| `agents[].role` | A company role title: "Enquiry Reply Clerk". |
| `agents[].job` | Must equal the `name` of one AUTOMATE job. |
| `agents[].trigger` | What starts it. On rung 3, a person running it. A schedule or an event only on rung 4. |
| `agents[].tools` | Each tool with the access it needs, least access first: "Read the enquiries inbox", "Create drafts". Key names only, never key values. |
| `agents[].person_approves` | Every outward action (send, post, publish, pay, book, delete, schedule) and every judgement call a person keeps. |
| `agents[].success_number` | One number, with a baseline, a target and a time window. |
| `agents[].cost_cap` | A monthly limit in money. *Default*: "$25 a month". |
| `agents[].provisional` | Optional, default `false`. `true` when the job behind it is a provisional AUTOMATE; it is not built until the open question is answered. |
| `next_moves` | Three to five actions, deletions first, each with an owner, doable this week. |

## Check before saving

1. The file parses as JSON.
2. Every job has all ten keys, and every agent has all seven. `hours_not_listed` and `core_work`, if present, follow the rules above.
3. Every `verdict` is one of the four values, spelled exactly.
4. `rung_now` is 1 to 4. `rung_next` is 1 to 4 or `null`, and follows the rule above.
5. `hours_per_week_total` equals the sum of the jobs' hours, counting `null` as 0. Every `null` hours row has `"estimate": true`.
6. Every `agents[].job` matches an AUTOMATE job's `name`.
7. No key, password or personal contact detail appears anywhere in the file.

## Filled example

A small physiotherapy clinic (an invented example, not a real business).

```json
{
  "business": "Riverside Physio (example)",
  "date": "2026-01-12",
  "hours_per_week_total": 26,
  "hours_not_listed": 138,
  "core_work": "Treating patients in clinic: the three physios' appointment hours",
  "jobs": [
    {
      "name": "Phone patients with appointment reminders",
      "owner": "Front desk",
      "hours_per_week": 3,
      "runs_per_week": 40,
      "verdict": "DELETE",
      "rung_now": 1,
      "rung_next": null,
      "hours_back_per_week": 3,
      "reason": "Should it exist: the booking system already texts every patient a reminder, so the calls repeat its work.",
      "estimate": false
    },
    {
      "name": "Write the weekly status report",
      "owner": "Clinic manager",
      "hours_per_week": 2,
      "runs_per_week": 1,
      "verdict": "DELETE",
      "rung_now": 1,
      "rung_next": null,
      "hours_back_per_week": 2,
      "reason": "Should it exist: it changes no decision, since nobody acts on it and the booking dashboard shows the same numbers live.",
      "estimate": false
    },
    {
      "name": "Answer new-patient enquiries",
      "owner": "Front desk",
      "hours_per_week": 8,
      "runs_per_week": 60,
      "verdict": "AUTOMATE",
      "rung_now": 2,
      "rung_next": 3,
      "hours_back_per_week": 5,
      "reason": "All six gates pass on recorded evidence: six question types, a written reply guide used for months, replies logged in the sent folder, and front desk approves every reply.",
      "estimate": true
    },
    {
      "name": "Chase unpaid invoices",
      "owner": "Clinic manager",
      "hours_per_week": 3,
      "runs_per_week": 15,
      "verdict": "AUTOMATE",
      "rung_now": 1,
      "rung_next": 3,
      "hours_back_per_week": 2,
      "reason": "All six gates pass on owner-reported evidence: the manager listed every step, input, decision and output, has chased the same way for over a year with three fixed reminders, and approves each email.",
      "estimate": false
    },
    {
      "name": "Send treatment reports to referring doctors",
      "owner": "Front desk",
      "hours_per_week": 6,
      "runs_per_week": 25,
      "verdict": "HAND-RUN FIRST",
      "rung_now": 1,
      "rung_next": 2,
      "hours_back_per_week": 0,
      "reason": "Short and simple fails: the format changes by referring practice and nobody can list the steps without guessing.",
      "estimate": true
    },
    {
      "name": "Review clinical notes",
      "owner": "Lead physio",
      "hours_per_week": 4,
      "runs_per_week": 1,
      "verdict": "KEEP BY HAND",
      "rung_now": 1,
      "rung_next": null,
      "hours_back_per_week": 0,
      "reason": "Worth it fails: the lead physio confirmed this is clinical judgement, already quick, and nothing waits on it.",
      "estimate": false
    }
  ],
  "agents": [
    {
      "role": "Enquiry Reply Clerk",
      "job": "Answer new-patient enquiries",
      "trigger": "Front desk runs it each morning and after lunch on the enquiries inbox",
      "tools": ["Read the enquiries inbox", "Create email drafts (no sending)", "Read the price list and opening hours file"],
      "person_approves": ["Every reply before it is sent", "Any question about symptoms or treatment", "Any booking or cancellation"],
      "success_number": "Drafts sent with no edits: baseline none, target 8 of 10 over four weeks; first reply time from 6 hours (estimate) to under 2",
      "cost_cap": "$25 a month"
    },
    {
      "role": "Invoice Follow-up Clerk",
      "job": "Chase unpaid invoices",
      "trigger": "Clinic manager runs it every Monday",
      "tools": ["Read the unpaid invoices export", "Create email drafts (no sending)"],
      "person_approves": ["Every reminder before it is sent", "Any payment plan, discount or write-off"],
      "success_number": "Average days to get paid from 34 to 20 within eight weeks",
      "cost_cap": "$10 a month"
    }
  ],
  "next_moves": [
    "Stop the reminder calls this week; the booking system's texts cover them. Owner: clinic manager.",
    "Stop the weekly status report and share the booking dashboard link instead. Owner: clinic manager.",
    "Run AUTOMATE LAST to write the Enquiry Reply Clerk blueprint. Owner: front desk lead.",
    "Write the report steps for the two practices that refer most and log five runs. Owner: front desk.",
    "Hold the first WEEKLY CADENCE session one week from today. Owner: clinic owner."
  ]
}
```
