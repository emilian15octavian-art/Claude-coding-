#!/usr/bin/env node
// TeammateIdle hook: prints the next unchecked item of TASKS.md so an idle teammate knows where to go next.
// Default: stdout + exit 0 (the teammate may go idle; nothing loops). With TEAMMATE_IDLE_NUDGE=1 it writes the same
// text to stderr and exits 2, which the hooks contract turns into feedback that keeps the teammate working.
import fs from 'node:fs';
import path from 'node:path';

let input = {};
try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { process.stderr.write(`teammate-idle: hook input not JSON (${e.message})\n`); }
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
let text = '';
try { text = fs.readFileSync(path.join(root, 'TASKS.md'), 'utf8'); } catch (e) { process.stderr.write(`teammate-idle: no TASKS.md in ${root} (${e.code})\n`); process.exit(0); }

const next = text.split('\n').find((l) => /^\s*- \[ \] /.test(l));
if (!next) { process.stdout.write('TASKS.md has no unchecked item: report that and stop.\n'); process.exit(0); }
const msg = `Next unchecked TASKS.md item: ${next.trim().replace(/^- \[ \] /, '').slice(0, 300)}\nPick it up on your own worktree branch, then tick it with the commit hash.`;
if (process.env.TEAMMATE_IDLE_NUDGE === '1') { process.stderr.write(`${msg}\n`); process.exit(2); }
process.stdout.write(`${msg}\n`);
process.exit(0);
