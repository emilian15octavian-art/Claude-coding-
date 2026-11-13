---
name: write-a-skill
description: Decide when to save a way of working as a project skill and how to write it. Use at the end of any task that needed a procedure you had to work out, or that the user is likely to ask for again.
---

# Write a skill when the task calls for one

The user asked for this as a standing rule: write skills for yourself as the work demands.

Write or update a skill when one of these is true:
- You had to work out a procedure that is not obvious from the code (a test setup, a deploy path, a workaround).
- A mistake happened that a written step would have prevented.
- The same kind of request has come up twice.

Do not write one for a one-off task, or to record what was done. A skill says how to do something next time.

How:
1. One folder per skill in `.claude/skills/<name>/SKILL.md`, with `name` and a `description` that says what it does and when to use it.
2. Numbered steps with the exact commands and paths. Include the trap that made the skill necessary and how to notice it.
3. No secrets, keys, tokens or the user's email address.
4. If an existing skill covers most of it, extend that skill.
5. Commit it with the change it belongs to and mention the new skill in one line to the user.
