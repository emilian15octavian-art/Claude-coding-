#!/usr/bin/env node
// Merge a settings snippet into a Claude Code settings.json without losing anything.
//   node merge-claude-settings.mjs <settings.json> <snippet.json> [--dry-run]
// Rules: existing keys and values always win; missing keys are added; arrays of plain values are unioned; hook entries
// are appended only when the same event + matcher + command is not there yet; a timestamped backup is written before
// any change; when nothing changes nothing is written (idempotent). Exit 0 ok, 1 error (the settings file is untouched).
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const [target, snippetPath] = args.filter((a) => !a.startsWith('--'));
if (!target || !snippetPath) {
  process.stderr.write('usage: merge-claude-settings.mjs <settings.json> <snippet.json> [--dry-run]\n');
  process.exit(1);
}

const readJson = (file, label) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    process.stderr.write(`merge: ${label} ${file} is not readable JSON: ${e.message}\n`);
    return process.exit(1);
  }
};
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const added = [];

const sameMatcher = (a, b) => (a.matcher || '') === (b.matcher || '');
const hasHandler = (entries, matcher, h) => entries.some((e) => sameMatcher(e, { matcher }) && (e.hooks || []).some((x) => x.type === h.type && x.command === h.command));

function mergeHooks(existing, incoming, where) {
  for (const [event, entries] of Object.entries(incoming)) {
    if (!Array.isArray(existing[event])) {
      if (existing[event] === undefined) { existing[event] = entries; added.push(`${where}.${event}: ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}`); }
      continue;
    }
    for (const entry of entries) {
      const missing = (entry.hooks || []).filter((h) => !hasHandler(existing[event], entry.matcher, h));
      if (missing.length) {
        existing[event].push({ ...entry, hooks: missing });
        added.push(`${where}.${event} [${entry.matcher || 'all'}]: ${missing.map((h) => h.command).join(', ')}`);
      }
    }
  }
}

function merge(existing, incoming, where) {
  for (const [k, v] of Object.entries(incoming)) {
    const here = where ? `${where}.${k}` : k;
    if (!(k in existing)) { existing[k] = v; added.push(here); continue; }
    if (k === 'hooks' && isObj(existing[k]) && isObj(v)) mergeHooks(existing[k], v, here);
    else if (isObj(existing[k]) && isObj(v)) merge(existing[k], v, here);
    else if (Array.isArray(existing[k]) && Array.isArray(v) && v.every((x) => typeof x !== 'object')) {
      for (const x of v) if (!existing[k].includes(x)) { existing[k].push(x); added.push(`${here}: ${x}`); }
    }
  }
}

const snippet = readJson(snippetPath, 'snippet');
const exists = fs.existsSync(target);
const settings = exists ? readJson(target, 'settings') : {};
if (!isObj(settings) || !isObj(snippet)) { process.stderr.write('merge: both files must contain a JSON object\n'); process.exit(1); }
merge(settings, snippet, '');

if (!added.length) { process.stdout.write(`settings unchanged: ${target}\n`); process.exit(0); }
for (const a of added) process.stdout.write(`${dry ? 'would add' : 'added'} ${a}\n`);
if (dry) process.exit(0);
if (exists) {
  const backup = `${target}.bak-${new Date().toISOString().replace(/[-:.]/g, '')}`;
  fs.copyFileSync(target, backup);
  process.stdout.write(`backup written: ${backup}\n`);
} else fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(settings, null, 2)}\n`);
process.stdout.write(`settings written: ${target}\n`);
