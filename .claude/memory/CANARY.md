# Memory canary
Token: **CANARY-BD316-7AB41916**
Planted: 2026-12-08 by session_017gMmfFikGmtgdXG5QLXWNT

## Method (canary test)
1. A random token lives only in this file. No chat contains it except by reading the repo.
2. At session start every session runs `node scripts/memory/canary.mjs` and states the token in its first reply to Dip.
   Right token = the shared memory loaded. Missing/wrong = memory did NOT load; stop and pull the repo before work.
3. Recall probes below check that facts, not just the file, made it into context. Answer them from the memory files.
4. Rotate the token weekly (`node scripts/memory/canary.mjs --rotate`) so a stale cached copy fails the test.

## Recall probes (answers are in OWNER.md / SESSIONS.md)
- Owner's name? -> Dip
- Site launch date? -> 10 December 2026
- Where do posts go out? -> only through the site hive (Postiz)
- Which session owns the mother brain? -> session_017gMmfHFoqBxzBCL48n66MV
