#!/usr/bin/env node
// Installs career-ops (jobs) and the PhD guides (education) at vetted, pinned commits. Safe to run again.
//   node scripts/career/setup.mjs            install or check; prints the folders to use
// Personal data goes to ~/career-ops-data, never into this public repository.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const TOOLS = [
  // scanned 2026-12-25; a new commit needs a new scan
  { name: 'career-ops', repo: 'https://github.com/career-ops-hq/career-ops', sha: '9f657a7a14e95df7462d3cc645533befdd6a2f8d', npm: true },
  { name: 'phd-guides', repo: 'https://github.com/Tqhuyen/phd-search-agent', sha: 'dc6a84c4229e7a84fb49064f8d46e23b184d831b' },
];
const DATA = join(homedir(), 'career-ops-data');
const [maj, min] = process.versions.node.split('.').map(Number);
if (maj < 22 || (maj === 22 && min < 19)) { console.error(`career-ops needs Node 22.19 or newer; this is ${process.version}.`); process.exit(1); }

for (const t of TOOLS) {
  const dir = join(homedir(), t.name);
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
  if (existsSync(dir) && !existsSync(join(dir, '.git'))) { console.error(`${dir} exists but is not ours. Left alone.`); process.exit(1); }
  if (!existsSync(dir)) { mkdirSync(dir); git('init', '-q'); git('remote', 'add', 'origin', t.repo); }
  let head = '';
  try { head = execFileSync('git', ['-C', dir, 'rev-parse', '-q', '--verify', 'HEAD'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* fresh folder */ }
  if (head !== t.sha) {
    git('fetch', '-q', '--depth', '1', 'origin', t.sha);
    git('-c', 'advice.detachedHead=false', 'checkout', '-q', t.sha); // stops by itself if local edits would be lost
  }
  if (t.npm && !existsSync(join(dir, 'node_modules'))) {
    // No install scripts: nothing downloaded runs by itself. shell is needed for npm.cmd on Windows (fixed arguments only).
    execFileSync('npm install --ignore-scripts --no-audit --no-fund --silent', { cwd: dir, shell: true, stdio: ['ignore', 'ignore', 'inherit'] });
  }
  console.log(`${t.name} ready: ${dir} (${t.sha.slice(0, 7)})`);
}
mkdirSync(DATA, { recursive: true });
writeFileSync(join(homedir(), 'career-ops', '.career-ops-data'), DATA + '\n');
console.log(`personal data folder: ${DATA}`);
