#!/usr/bin/env node
// "Is it installed?" answered with proof, never from memory (DIP, 30 Dec 2026).
//   node scripts/toolbelt/installed.mjs <name or link> [more...]
// Looks for matching tools and skills, runs each tool's real test now (installs it if missing),
// and checks that the skill is on GitHub main. Exit 1 = not done: finish it before answering.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { tools } = JSON.parse(readFileSync(join(ROOT, 'scripts/toolbelt/tools.json'), 'utf8'));
const run = (cmd, a) => spawnSync(cmd, a, { cwd: ROOT, encoding: 'utf8', timeout: 900000, maxBuffer: 1 << 26 });
const clean = (u) => u.toLowerCase().replace(/^https?:\/\/(www\.)?(github\.com\/)?/, '').split(/[?#]/)[0].replace(/\.git$|\/$/g, '');
const words = process.argv.slice(2).filter((w) => !w.startsWith('-')).map(clean).filter(Boolean);
if (!words.length) { console.log('Say what to look for: node scripts/toolbelt/installed.mjs <name or link>'); process.exit(2); }

run('git', ['fetch', '-q', 'origin', 'main']);
const main = new Set(run('git', ['ls-tree', '-r', '--name-only', 'origin/main', '.claude/skills']).stdout.split('\n'));
const skills = readdirSync(join(ROOT, '.claude/skills'));
let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(`${ok ? '✅' : '❌'} ${text}`); };

for (const w of words) {
  const hit = tools.filter((t) => [t.id, t.link, ...(t.also || [])].some((x) => clean(String(x)).includes(w)));
  const last = w.split('/').pop();
  const own = skills.filter((s) => s.includes(last));
  if (!hit.length && !own.length) { say(false, `${w}: not here. Install it now with the add-link skill, then run this again.`); continue; }
  for (const t of hit) {
    if (t.tier === 'out') { console.log(`⛔ ${t.id}: left out on purpose. ${t.why || ''}`); continue; }
    if (t.tier === 'pc' || t.tier === 'read') { console.log(`ℹ️  ${t.id}: ${t.tier === 'pc' ? 'runs only on DIP\'s PC, NOT installed here' : 'something to read, nothing to install'}. ${t.why || t.limit || ''}`); continue; }
    const r = run('node', ['scripts/toolbelt/check.mjs', '--install', '--only', t.id]);
    say(r.status === 0, `${t.id}: ${r.status === 0 ? 'installed, real test passed now' : 'test FAILED\n' + (r.stdout + r.stderr).trim().split('\n').slice(-4).join('\n')}`);
  }
  for (const s of own) say(main.has(`.claude/skills/${s}/SKILL.md`), `skill ${s}: ${main.has(`.claude/skills/${s}/SKILL.md`) ? 'on main, every chat gets it' : 'NOT on GitHub main yet: commit and push'}`);
}
console.log(bad ? `NOT DONE: ${bad} problem(s). Fix them before telling DIP it is installed.` : 'DONE.');
process.exit(bad ? 1 : 0);
