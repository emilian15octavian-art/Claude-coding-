#!/usr/bin/env node
// PostToolUse hook (matcher Edit|Write|MultiEdit): looks ONLY at the lines this edit added and blocks (exit 2, file:line on
// stderr) when they carry a shortcut: placeholder marker, type-check silencing (including the any-cast), focused/skipped tests, an empty
// catch block or a lint-silencing comment. Existing lines are never judged. Docs (.md/.txt), the checker files themselves
// and test fixtures are allowlisted. Malformed input or an unreadable file never blocks (exit 0).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const J = (...p) => p.join('');
// patterns are assembled from fragments so this file does not contain the words it hunts for
const RULES = [
  ['placeholder marker', new RegExp(`\\b(?:${J('TO', 'DO')}|${J('FIX', 'ME')}|${J('X', 'XX')})\\b`)],
  ['type-check silencing', new RegExp(`@ts-(?:${J('ig', 'nore')}|nocheck)|\\bas ${J('an', 'y')}\\b`)],
  ['skipped or focused test', /\b(?:test|it|describe)\.(?:skip|only)\(|\bx(?:it|describe)\(/],
  ['empty catch', /catch\s*(?:\([^)]*\))?\s*\{\s*\}/],
  ['lint silencing', new RegExp(`${J('eslint', '-disable')}`)],
];
const MULTILINE_EMPTY_CATCH = /catch\s*(?:\([^)]*\))?\s*\{\s*\n\s*\}/g;
const ALLOW = [
  /(^|\/)\.claude\/hooks\/(anti-sabotage|test-hooks)\.mjs$/,
  /(^|\/)\.claude\/shield\//,
  /(^|\/)\.claude\/tools\/integrity-check\.sh$/,
  /(^|\/)\.claude\/supervisor\//,
  /(^|\/)scripts\/checks\/(rules|shield)\.mjs$/,
  /(^|\/)(fixtures?|__fixtures__)\//,
  /\.fixture\.[a-z]+$/,
  /\.(md|txt)$/,
];

const input = (() => { try { return JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { process.stderr.write(`anti-sabotage: hook input not JSON (${e.message})\n`); return {}; } })();
const ti = input.tool_input || {};
const file = String(ti.file_path || '');
if (!file || ALLOW.some((re) => re.test(file.replace(/\\/g, '/')))) process.exit(0);

// Write replaces the whole file: compare with the committed version so only lines this call adds are judged
// (a new or untracked file has no committed version: every line is new)
function committed(p) {
  try {
    const dir = path.dirname(path.resolve(p));
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const rel = path.relative(top, path.resolve(p)).split(path.sep).join('/');
    return execFileSync('git', ['show', `HEAD:${rel}`], { cwd: top, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 << 20 });
  } catch (e) { process.stderr.write(`anti-sabotage: no committed version of ${p} (${e.status ?? e.code}); judging every line\n`); return ''; }
}

// the edits of this call: [{ oldText, newText }]
const edits = Array.isArray(ti.edits) ? ti.edits.map((e) => ({ oldText: e.old_string || '', newText: e.new_string || '' }))
  : typeof ti.content === 'string' ? [{ oldText: committed(file), newText: ti.content }]
    : typeof ti.new_string === 'string' ? [{ oldText: ti.old_string || '', newText: ti.new_string }] : [];
if (!edits.length) process.exit(0);

let fileText = '';
try { fileText = fs.readFileSync(file, 'utf8'); } catch (e) { process.stderr.write(`anti-sabotage: cannot read ${file} for line numbers (${e.code}); using edit-relative lines\n`); }

const hits = [];
for (const { oldText, newText } of edits) {
  const at = fileText.indexOf(newText);
  const base = at >= 0 ? fileText.slice(0, at).split('\n').length : 1;
  // multiset difference: a line counts as added only when the edit has more copies of it than before
  const seen = new Map();
  for (const l of oldText.split('\n')) seen.set(l, (seen.get(l) || 0) + 1);
  newText.split('\n').forEach((line, i) => {
    if (seen.get(line) > 0) { seen.set(line, seen.get(line) - 1); return; }
    for (const [name, re] of RULES) if (re.test(line)) hits.push({ line: base + i, name, text: line.trim().slice(0, 100) });
  });
  const before = (oldText.match(MULTILINE_EMPTY_CATCH) || []).length;
  const found = [...newText.matchAll(MULTILINE_EMPTY_CATCH)];
  if (found.length > before) hits.push({ line: base + newText.slice(0, found[found.length - 1].index).split('\n').length - 1, name: 'empty catch', text: 'catch block with an empty body' });
}
if (!hits.length) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const shown = path.isAbsolute(file) ? path.relative(root, file) || file : file;
process.stderr.write(`Flagged by .claude/hooks/anti-sabotage.mjs (the edit is already written): the lines you just added contain shortcuts. Fix the root cause, do not silence it.\n`);
for (const h of hits.slice(0, 10)) process.stderr.write(`${shown}:${h.line}: ${h.name}: ${h.text}\n`);
process.exit(2);
