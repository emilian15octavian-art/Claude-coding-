# Skill template

Use this when the agent is a procedure a person triggers. Write it to `.claude/skills/<role-slug>/SKILL.md` in the user's project. Replace every `<...>` with text from the blueprint. Keep the Safety section word for word.

The description decides when Claude picks the skill up, so start it with what the skill produces, then "Use when" and the words the user will type.

---

```markdown
---
name: <role-slug>
description: <What it produces, one clause>. Use when the user says "<trigger phrase 1>", "<trigger phrase 2>" or "<trigger phrase 3>".
---

# <Role title>

<The job in one sentence, from the blueprint.>

## Inputs

- <input>: <where it comes from, format>

## Access

Use only these tools, at these levels:
- <tool>: <access level>

Keys come from environment variables: <VARIABLE_NAME>. The values live in the user's own `.env`.

## Safety

- Draft, never act. Every send, post, publish, payment, booking, cancellation, deletion or schedule stops at a draft and waits for the user's explicit yes in this session.
- Never print a key or password, and never write one into a file or the log.
- Stay inside the access above. If a step needs more, stop and say what is missing.
- Stop when the monthly cost cap of <cap> is reached, log `failed: cost cap`, and tell the user.

## Steps

1. <step from the blueprint>. Status: `<status>`.
   Done when: <checkable condition>.
2. <step>. Status: `<status>`.
   Done when: <checkable condition>.
3. Write one line per item to `agents/<role-slug>/runs.md`: date, input, result, status.
   Done when: every item handled this run has a log line.

## A person approves

- <every outward action and judgement call from the blueprint>

## Reply shape

    ## <ROLE TITLE>: <date>
    Handled: <n> · Drafted: <n> · Needs a person: <n> · Skipped: <n>

    | # | Item | Status | Draft or note |

    Waiting for your yes: <list of drafts>

    Next: <one action>
    Status: DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT

## Switch it off

<the off switch from the blueprint>
```

---

## Before saving

1. The `name` equals the folder name.
2. Every blueprint step appears, in order, with its status.
3. The Safety section is present and unchanged.
4. No key value, password or personal contact detail appears anywhere.
