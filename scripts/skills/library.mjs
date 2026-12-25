#!/usr/bin/env node
// Open skills library: thousands of skills on the shelf, none loaded until needed.
//   node scripts/skills/library.mjs find <words>   best 8 matches
//   node scripts/skills/library.mjs get <name>     fetch one skill (pinned commit), print its path
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'https://github.com/sickn33/agentic-awesome-skills';
const SHA = '45678770bf069ea32d8d3bbed34496e2ce6f1c74'; // scanned 2026-12-25; a new commit needs a new scan
const LIB = join(dirname(fileURLToPath(import.meta.url)), '../../.claude/library/open-skills');
const read = (f) => readFileSync(join(LIB, f), 'utf8').trim().split(/\r?\n/).map((l) => l.split('\t'));
const [cmd, ...args] = process.argv.slice(2);

if (cmd === 'find' && args.length) {
  const words = args.join(' ').toLowerCase().split(/\s+/);
  const hits = read('index.tsv').map((r) => {
    const [id, , , cat, desc] = r.map((s) => s.toLowerCase());
    const s = words.reduce((n, w) => n + (id.includes(w) ? 3 : 0) + (cat.includes(w) ? 2 : 0) + (desc.includes(w) ? 1 : 0), 0);
    const all = words.every((w) => id.includes(w) || cat.includes(w) || desc.includes(w));
    return [s + (all ? 5 : 0), r];
  }).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 8);
  console.log(hits.length ? hits.map(([, [id, risk, , , desc]]) => `${id} [${risk}] ${desc}`).join('\n') : 'No match. Try other words.');
} else if (cmd === 'get' && args.length === 1) {
  const id = args[0];
  const held = read('held.tsv').find(([h]) => h === id);
  if (held) { console.error(`HELD (${held[1]}): not available until Holy Ghost clears it.`); process.exit(2); }
  const row = read('index.tsv').find(([n]) => n === id);
  if (!row) { console.error('Unknown skill. Use find first.'); process.exit(1); }
  const dir = join(homedir(), '.cache', 'bd316-open-skills');
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    git('init', '-q'); git('remote', 'add', 'origin', REPO); git('sparse-checkout', 'init', '--cone');
  }
  git('sparse-checkout', 'add', `skills/${id}`);
  git('fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', SHA);
  git('-c', 'advice.detachedHead=false', 'checkout', '-q', SHA);
  if (git('rev-parse', 'HEAD') !== SHA) throw new Error('wrong commit');
  console.log(join(dir, 'skills', id, 'SKILL.md'));
  if (row[1] !== 'safe') console.log(`Risk "${row[1]}": it can change files, accounts or spend money. Read it, run none of its scripts or installs before Holy Ghost checks them.`);
} else {
  console.error('Usage: library.mjs find <words> | get <name>'); process.exit(1);
}
