// Holy Ghost shield: scanner tests, hook tests, and the bash installer run twice into a temp HOME + project.
// (The PowerShell installer is not run here; it mirrors the bash steps.)
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { result, root } from './lib.mjs';

const r = result('shield', 'Holy Ghost shield: scanner, hooks and idempotent installer');
const run = (cmd, args, env = {}) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } });

for (const t of ['.claude/shield/test-shield.mjs', '.claude/hooks/test-hooks.mjs']) {
  const p = run(process.execPath, [t]);
  if (p.status !== 0) r.error(`${t} failed (exit ${p.status}): ${(p.stdout + p.stderr).split('\n').filter((l) => /^BAD|FAILED/.test(l)).slice(0, 5).join(' | ')}`, 'Run the test file directly and fix the failing case.');
}

// Cyber-security niche: the agent says it, and its library is valid (https links only, every item has a domain)
{
  const agent = fs.readFileSync(path.join(root, '.claude/agents/holy-ghost.md'), 'utf8');
  if (!/Cyber-security niche \(defensive\)/.test(agent) || !agent.includes('.claude/shield/cyber-resources.json')) r.error('holy-ghost.md lost its cyber-security niche or the link to its library', 'Restore the "Cyber-security niche (defensive)" section.');
  let lib = null;
  try { lib = JSON.parse(fs.readFileSync(path.join(root, '.claude/shield/cyber-resources.json'), 'utf8')); } catch (err) { r.error(`cyber-resources.json does not load: ${err.message}`); }
  if (lib) {
    if (!lib.credit || !lib.source || !Array.isArray(lib.items) || lib.items.length < 300) r.error(`cyber-resources.json: credit/source missing or only ${lib.items?.length ?? 0} items (expected 300+)`);
    const bad = (lib.items ?? []).filter((i) => !/^https:\/\//.test(i.url) || !i.title || !lib.domains.includes(i.domain));
    if (bad.length) r.error(`cyber-resources.json: ${bad.length} item(s) without an https link, a title or a known domain (first: ${JSON.stringify(bad[0]).slice(0, 120)})`);
    if (new Set(lib.items.map((i) => i.url)).size !== lib.items.length) r.error('cyber-resources.json lists a link twice');
  }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hg-install-'));
const home = path.join(tmp, 'home');
const project = path.join(tmp, 'project');
fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
fs.mkdirSync(project);
const userSettings = { model: 'user-choice', permissions: { allow: ['Bash'] }, hooks: { PostToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'echo user-hook' }] }] } };
fs.writeFileSync(path.join(home, '.claude/settings.json'), `${JSON.stringify(userSettings, null, 2)}\n`);

const snapshot = (dir) => {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else out[path.relative(tmp, f)] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } };
  walk(dir);
  return out;
};
const install = (...extra) => run('bash', ['scripts/install-holy-ghost.sh', '--project', project, ...extra], { HOME: home });

const dry = install('--dry-run');
if (dry.status !== 0 || !/would copy/.test(dry.stdout)) r.error(`dry run exit ${dry.status}: ${dry.stderr.slice(0, 200)}`, 'Fix scripts/install-holy-ghost.sh.');
if (fs.existsSync(path.join(home, '.claude/shield')) || fs.existsSync(path.join(project, '.claude'))) r.error('dry run wrote files', 'A dry run must not change anything.');

const first = install();
if (first.status !== 0) r.error(`first install exit ${first.status}: ${first.stderr.slice(0, 300)}`, 'Fix scripts/install-holy-ghost.sh.');
const after1 = snapshot(tmp);
const second = install();
const after2 = snapshot(tmp);
if (second.status !== 0 || !/nothing to change/.test(second.stdout)) r.error(`second install not a no-op (exit ${second.status}): ${second.stdout.split('\n').filter((l) => !/^unchanged|^==/.test(l)).join(' | ').slice(0, 300)}`, 'The installer must be idempotent.');
if (JSON.stringify(after1) !== JSON.stringify(after2)) r.error('second install changed files (or wrote another backup)', 'The installer must be idempotent.');

for (const f of ['agents/holy-ghost.md', 'shield/scan-threat.mjs', 'shield/test-shield.mjs']) {
  for (const base of [path.join(home, '.claude'), path.join(project, '.claude')]) if (!fs.existsSync(path.join(base, f))) r.error(`missing after install: ${path.join(base, f)}`, 'Fix the file list in the installer.');
}
const merged = JSON.parse(fs.readFileSync(path.join(home, '.claude/settings.json'), 'utf8'));
const cmds = (merged.hooks.PostToolUse || []).flatMap((e) => (e.hooks || []).map((h) => h.command));
if (merged.model !== 'user-choice' || merged.permissions.allow[0] !== 'Bash') r.error('existing user keys were not kept', 'The merge must never overwrite existing values.');
if (!cmds.includes('echo user-hook')) r.error('existing user hook was lost', 'The merge must keep user hooks.');
if (cmds.filter((c) => /scan-threat\.mjs/.test(c)).length !== 1) r.error('shield hook missing or duplicated in user settings', 'Exactly one shield hook entry is expected.');
const backups = Object.keys(after2).filter((f) => /settings\.json\.bak-/.test(f) && f.startsWith('home'));
if (backups.length !== 1 || !fs.readFileSync(path.join(tmp, backups[0]), 'utf8').includes('user-choice')) r.error('expected exactly one backup of the original settings', 'Write a backup before the first merge.');
if (!fs.existsSync(path.join(project, '.claude/settings.json'))) r.error('project settings.json not created', 'The merge creates a missing settings file.');

const bad = path.join(tmp, 'bad.json');
fs.writeFileSync(bad, '{ not json');
const m = run(process.execPath, ['scripts/tools/merge-claude-settings.mjs', bad, '.claude/shield/settings-snippet.json']);
if (m.status !== 1 || fs.readFileSync(bad, 'utf8') !== '{ not json') r.error(`broken settings JSON: exit ${m.status}`, 'Refuse to touch a settings file that is not valid JSON.');

fs.rmSync(tmp, { recursive: true, force: true });
r.note('PowerShell installer not executed (no PowerShell on this machine).');
r.finish();
