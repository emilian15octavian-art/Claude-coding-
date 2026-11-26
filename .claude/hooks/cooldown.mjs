#!/usr/bin/env node
// ⏳ PostToolUseFailure / StopFailure hook: when a tool or the model fails with a rate limit, cooldown or timeout
// (HTTP 429/503/529, "rate limit", "Retry-After", "overloaded", "ETIMEDOUT"), log the provider and when it is free again
// to .claude/runtime/cooldowns.json (gitignored) and tell Claude to switch to work that does not need that provider.
import fs from 'node:fs';
import path from 'node:path';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
// the network proxy appends a routine note ("[agent-proxy] … HTTP 408, 429 or 5xx means …") to failed shell commands:
// it is not a rate limit, so it is cut off before matching (it made Bash look rate-limited on 25 Nov 2026)
const text = JSON.stringify([input.error, input.tool_response, input.message, input.reason, input.error_details].filter(Boolean))
  .replace(/\[agent-proxy\][\s\S]*/g, '').slice(0, 4000);
// broad on purpose (any rate-limit wording is a real signal), minus the one known false alarm: an installer saying
// "GitHub API may be rate-limited" next to a 403 (26 Nov 2026)
const signal = text.replace(/may be rate.?limited/gi, '');
if (!/\b(HTTP|status|code)[ :=]*(429|503|529)\b|too many requests|rate.?limit(ed|ing)?\b|retry-after|overloaded|quota exceeded|RESOURCE_EXHAUSTED|ETIMEDOUT|timed out after/i.test(signal)) process.exit(0);

const after = Number(text.match(/retry-after["'\s:=]+(\d+)/i)?.[1] || 60);
const host = text.match(/https?:\/\/([a-z0-9.-]+)/i)?.[1]
  || (input.hook_event_name === 'StopFailure' ? 'model' : (input.tool_name || 'unknown'));
const file = path.join(root, '.claude/runtime/cooldowns.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
let all = {};
try { all = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { all = {}; }
const now = Date.now();
for (const [k, v] of Object.entries(all)) if (Date.parse(v.until) < now) delete all[k];
all[host] = { until: new Date(now + after * 1000).toISOString(), seen: new Date(now).toISOString(), event: input.hook_event_name || '', sample: text.slice(0, 160) };
fs.writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);

const free = Object.keys(all).join(', ');
const msg = `Cooldown: ${host} is rate-limited until ${all[host].until} (logged in .claude/runtime/cooldowns.json; cooling: ${free}). `
  + 'Do not retry it before then. Pick the highest-priority open item in TASK_QUEUE.md whose provider is not cooling, or work that needs no outside API (code, tests, local ffmpeg).';
if (input.hook_event_name === 'PostToolUseFailure') {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUseFailure', additionalContext: msg } }));
} else {
  process.stdout.write(JSON.stringify({ systemMessage: msg }));
}
process.exit(0);
