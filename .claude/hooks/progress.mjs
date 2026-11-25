#!/usr/bin/env node
// 📋 TaskCompleted / Stop hook: appends finished tasks and session stops to .claude/runtime/progress.jsonl (gitignored),
// so the next session can see what was done. It never edits TASK_QUEUE.md itself (that file is curated and committed;
// writing it on every stop would leave the repository dirty forever). Respects stop_hook_active (no loops).
import fs from 'node:fs';
import path from 'node:path';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const file = path.join(root, '.claude/runtime/progress.jsonl');
fs.mkdirSync(path.dirname(file), { recursive: true });
const entry = { at: new Date().toISOString(), event: input.hook_event_name || '', session: String(input.session_id || '').slice(0, 12) };
if (input.task_subject || input.task_id) Object.assign(entry, { task: input.task_subject || '', id: input.task_id || '' });
fs.appendFileSync(file, `${JSON.stringify(entry)}\n`);
process.exit(0);
