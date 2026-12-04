#!/usr/bin/env node
// Re-injects the working state after a compaction: the STATE.md snapshot and the open TASKS.md items (unchecked,
// in progress, blocked; top-level only). Plain stdout, capped well under the 10,000 character hook limit.
// Wire it as SessionStart with matcher "compact" (plain stdout becomes context there); a PostCompact hook only
// shows output to the user. Never fails the session.
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const read = (rel) => { try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch (e) { process.stderr.write(`post-compact: ${rel} not readable (${e.code})\n`); return ''; } };
const state = read('.claude/supervisor/STATE.md').trim();
const open = read('TASKS.md').split('\n').filter((l) => /^- \[[ ~!]\] /.test(l)).map((l) => l.slice(0, 220));
const out = [];
if (state) out.push('## Supervisor STATE (re-injected after compaction)', state.slice(0, 4500));
if (open.length) out.push('## Open TASKS.md items', ...open.slice(0, 15));
out.push('Resume from these; do not ask what you were working on. Check `git status` and `git log -n 10 --oneline` first.');
process.stdout.write(`${out.join('\n').slice(0, 9000)}\n`);
process.exit(0);
