#!/usr/bin/env node
// Stop-tier supervisor (fast, < 60 s). Called from .claude/library/scripts/verify_before_stop.py, which ledger.mjs
// runs on every Stop. Checks the work that is not on production yet:
//   scope = commits not yet on <remote>/main (merge-base) + staged + unstaged + untracked files
//   1. anti-sabotage scan of ADDED lines: TODO/FIXME/XXX, "not implemented", @ts-ignore/@ts-nocheck, "as any",
//      eslint-disable, test .skip/.only/xit/xdescribe, empty catch blocks; and in test files, assertions that were
//      net-deleted (more assertion lines removed than added).
//   2. changed-file lint: ESLint for .js/.mjs the ESLint config covers, `node --check` for other .js/.mjs (.claude/ too).
//   3. `npm run check:worker` when worker/ (or its check) changed; a pass is cached by content hash.
// Exit 0 = clean, 2 = problems (printed on stderr), 0 with a note when the scope cannot be computed (not a git repo).
// Missing tooling is a problem, not a silent pass: if there are JS files to lint and ESLint cannot run, it blocks.
// The full `npm run check` (22 checks) + `npm run hive:sim` stay the pre-push gate; this is only the quick tier.
// Options: --root <dir> (default: git toplevel of cwd), --base <ref> (default: merge-base with gitlab|origin|codeberg/main),
//          --no-lint, --no-worker (used by the hook tests). Never edit this file to make a change pass.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
const sh = (cmd, a, o = {}) => spawnSync(cmd, a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...o });

const top = sh('git', ['-C', opt('--root') || process.cwd(), 'rev-parse', '--show-toplevel']);
if (top.status !== 0) { process.stderr.write('supervisor: not a git repository, nothing to scan\n'); process.exit(0); }
const root = top.stdout.trim();
const git = (...a) => sh('git', ['-C', root, ...a]);

// --- scope ---------------------------------------------------------------------------------------------------------
function baseRef() {
  const given = opt('--base');
  if (given) return given;
  for (const ref of ['gitlab/main', 'origin/main', 'codeberg/main']) {
    if (git('rev-parse', '--verify', '-q', ref).status !== 0) continue;
    const mb = git('merge-base', 'HEAD', ref);
    if (mb.status === 0 && mb.stdout.trim()) return mb.stdout.trim();
  }
  return git('rev-parse', '--verify', '-q', 'HEAD').status === 0 ? 'HEAD' : null;
}
const base = baseRef();
// paths whose text may legitimately mention the forbidden words (docs, plans, the scanners themselves)
const EXEMPT = /\.(md|txt)$|^docs\/|^research\/|^package-lock\.json$|^graphify-out\/|^\.claude\/tools\/integrity-check\.sh$|^\.claude\/supervisor\/run-supervisor\.mjs$/;
const untracked = git('ls-files', '--others', '--exclude-standard', '-z').stdout.split('\0').filter(Boolean);
const diffText = base ? git('diff', '-U0', '--no-color', '--no-ext-diff', base, '--').stdout : '';
const changed = new Set(untracked);
if (base) git('diff', '--name-only', '--diff-filter=d', base, '--').stdout.split('\n').filter(Boolean).forEach((f) => changed.add(f));
const files = [...changed].filter((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).isFile());

// per file: added and removed lines
const hunks = new Map();
const entry = (f) => { if (!hunks.has(f)) hunks.set(f, { added: [], removed: [] }); return hunks.get(f); };
let cur = null, old = null;
for (const line of diffText.split('\n')) {
  if (line.startsWith('diff --git ')) { cur = null; old = null; continue; }
  if (line.startsWith('--- ')) { old = line === '--- /dev/null' ? null : line.slice(6); continue; }
  if (line.startsWith('+++ ')) { cur = line === '+++ /dev/null' ? old : line.slice(6); continue; }
  if (!cur) continue;
  if (line.startsWith('+')) entry(cur).added.push(line.slice(1));
  else if (line.startsWith('-')) entry(cur).removed.push(line.slice(1));
}
for (const f of untracked) {
  const p = path.join(root, f);
  try {
    const buf = fs.readFileSync(p);
    if (buf.length > 2 * 1024 * 1024 || buf.includes(0)) continue; // binary or huge: not source
    entry(f).added.push(...buf.toString('utf8').split('\n'));
  } catch (err) { process.stderr.write(`supervisor: cannot read ${f}: ${err.message}\n`); }
}
// --- 1. anti-sabotage scan ----------------------------------------------------------------------------------------
const RULES = [
  ['placeholder (TODO/FIXME/XXX)', /\b(TODO|FIXME|XXX)\b/],
  ['not-implemented stub', /\bnot (yet )?implemented\b/i],
  ['type-check silencing (@ts-ignore/@ts-nocheck)', /@ts-(ignore|nocheck)\b/],
  ['type escape ("as any")', /\bas any\b/],
  ['lint silencing (eslint-disable)', /eslint-disable/],
  ['skipped or focused test (.skip/.only/xit)', /\b(test|it|describe|suite)\.(skip|only)\s*\(|\bx(it|describe|test)\s*\(/],
  ['empty catch block (swallowed error)', /catch\s*(\([^)]*\))?\s*\{\s*\}/],
];
const SOURCE = /\.(m?[jt]sx?|cjs|astro|py|sh|json|jsonc|html|css|svelte|vue)$/;
const TESTFILE = /(^|\/)(tests?|__tests__)\/|^scripts\/checks\/|\.(test|spec)\.[cm]?[jt]sx?$|(^|\/)test-[^/]+\.m?js$/;
const ASSERT = /\b(assert(\.\w+)?|expect|ok|check|fail|t\.(is|ok|true|false|equal|deepEqual|throws|notOk))\s*\(/;
const problems = [];
const notes = [];
for (const [f, h] of hunks) {
  if (EXEMPT.test(f) || !SOURCE.test(f)) continue;
  for (const [name, re] of RULES) {
    const hits = h.added.filter((l) => re.test(l));
    if (hits.length) problems.push(`${name} in ${f}:\n    ${hits.slice(0, 3).map((l) => l.trim().slice(0, 150)).join('\n    ')}`);
  }
  if (TESTFILE.test(f)) {
    const gone = h.removed.filter((l) => ASSERT.test(l)).length;
    const added = h.added.filter((l) => ASSERT.test(l)).length;
    if (gone > added) problems.push(`net-deleted assertions in ${f}: ${gone} assertion line(s) removed, ${added} added. Tests may only get stronger; restore them or replace them with equal coverage.`);
  }
}
// --- 2. changed-file lint -----------------------------------------------------------------------------------------
const deadline = Date.now() + 50000; // the whole stop tier stays under 60 s
const left = () => Math.max(1000, deadline - Date.now());
const js = files.filter((f) => /\.(m?js|cjs)$/.test(f) && !/^(node_modules|dist|graphify-out|\.astro|reports)\//.test(f));
if (!flag('--no-lint') && js.length) {
  const covered = js.filter((f) => /^(worker|public|scripts)\//.test(f) && !/^public\/(sw\.js|tools\/clipper\/vendor\/|admin\/vendor\/)/.test(f));
  const other = js.filter((f) => !covered.includes(f));
  if (covered.length) {
    const eslint = path.join(root, 'node_modules/.bin/eslint');
    if (!fs.existsSync(eslint)) problems.push(`lint could not run: ${path.relative(root, eslint)} is missing (run \`npm ci\`), ${covered.length} changed JS file(s) unchecked`);
    else {
      const r = sh(eslint, ['--quiet', '--no-warn-ignored', ...covered], { cwd: root, timeout: left() });
      if (r.error) problems.push(`lint could not run: ${r.error.code || r.error.message} (ESLint timed out or failed to start)`);
      else if (r.status !== 0) problems.push(`ESLint:\n${(r.stdout + r.stderr).trim().slice(-1500)}`);
    }
  }
  for (const f of other) {
    const r = sh(process.execPath, ['--check', path.join(root, f)], { timeout: 10000 });
    if (r.status !== 0) problems.push(`syntax error in ${f}:\n${(r.stderr || '').trim().split('\n').slice(0, 5).join('\n')}`);
  }
}
// --- 3. check:worker when the worker changed ----------------------------------------------------------------------
if (!flag('--no-worker') && files.some((f) => f.startsWith('worker/') || f === 'scripts/checks/worker.mjs')) {
  const hash = crypto.createHash('sha256');
  for (const f of git('ls-files', '-co', '--exclude-standard', 'worker', 'scripts/checks/worker.mjs').stdout.split('\n').filter(Boolean).sort()) {
    try { hash.update(f).update(fs.readFileSync(path.join(root, f))); } catch { hash.update(`${f}:deleted`); }
  }
  const key = hash.digest('hex');
  const cacheFile = path.join(root, '.claude/runtime/supervisor-worker-pass.json');
  let cached = '';
  try { cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8')).hash; } catch { cached = ''; }
  if (cached !== key) {
    if (!fs.existsSync(path.join(root, 'dist/version.json'))) {
      notes.push('worker/ changed but dist/ is not built, so check:worker was not run here (it needs the built site). It runs in the pre-push `npm run check`.');
    } else {
      const r = sh('npm', ['run', '-s', 'check:worker'], { cwd: root, timeout: left() });
      if (r.error) problems.push(`check:worker could not finish in the stop tier (${r.error.code || r.error.message}); run \`npm run check:worker\` yourself`);
      else if (r.status !== 0) problems.push(`check:worker failed:\n${(r.stdout + r.stderr).split('\n').filter((l) => l.startsWith('- ')).slice(0, 8).join('\n')}`);
      else { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, `${JSON.stringify({ hash: key, at: new Date().toISOString() })}\n`); }
    }
  }
}
for (const n of notes) process.stderr.write(`supervisor note: ${n}\n`);
if (problems.length) {
  process.stderr.write(`Supervisor (base ${base ? base.slice(0, 12) : 'none'}): ${problems.length} problem(s) in work not yet on main. Fix the root cause; never weaken a test or this gate.\n- ${problems.join('\n- ')}\n`);
  process.exit(2);
}
process.exit(0);
