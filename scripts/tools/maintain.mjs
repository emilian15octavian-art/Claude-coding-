// `npm run maintain`: the maintenance round, run by hand (no code-host CI by design). Read-only: it changes no code,
// installs nothing and touches no live data. It reports:
//   1. dependency review: npm audit (high/critical = failure) and outdated packages (report only; updates are made
//      by a person on a branch and go through the normal checks, never automatically)
//   2. external links on the built site (streaming, social, tickets, shop) and future shows' ticket links
//   3. a smoke test of the key routes on the live site (status 200 and the page title), unless SMOKE=0
// Writes reports/maintenance.md; exit code 1 when something needs attention. Needs a built dist/ for step 2.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { reportDir, root } from '../checks/lib.mjs';

// Behind an HTTPS proxy (cloud sessions), Node's built-in fetch ignores HTTPS_PROXY and every request fails with
// "fetch failed". Route fetch through the proxy here, and let the child checks do the same. No proxy: nothing changes.
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  process.env.NODE_USE_ENV_PROXY = '1';
  try { const { EnvHttpProxyAgent, setGlobalDispatcher } = await import('undici'); setGlobalDispatcher(new EnvHttpProxyAgent()); } catch { /* older setup: checks report the failure */ }
}

const lines = ['# Maintenance round', '', `Run: ${new Date().toISOString()}`, ''];
let failed = false;
const sh = (cmd, args) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });

// 1) dependencies
const audit = sh('npm', ['audit', '--json']);
try {
  const v = JSON.parse(audit.stdout || '{}').metadata?.vulnerabilities ?? {};
  const bad = (v.high ?? 0) + (v.critical ?? 0);
  if (bad) failed = true;
  lines.push('## Dependencies', '', `${bad ? '❌' : '✅'} npm audit: ${v.critical ?? 0} critical, ${v.high ?? 0} high, ${v.moderate ?? 0} moderate, ${v.low ?? 0} low`);
} catch { lines.push('## Dependencies', '', '⚠️ npm audit could not run (offline?)'); }
const outdated = sh('npm', ['outdated', '--json']);
try {
  const o = JSON.parse(outdated.stdout || '{}');
  const rows = Object.entries(o).map(([n, x]) => `- ${n}: ${x.current} → wanted ${x.wanted}, latest ${x.latest}${String(x.latest).split('.')[0] !== String(x.current).split('.')[0] ? ' (major: needs approval)' : ''}`);
  lines.push('', rows.length ? `ℹ️ ${rows.length} outdated package(s) (update on a branch, then \`npm run check\`):` : '✅ All packages up to date', ...rows);
} catch { lines.push('', '⚠️ npm outdated could not run'); }

// 2) external links and tickets (existing checks)
lines.push('', '## Links and tickets', '');
for (const name of ['external-links', 'tickets']) {
  if (name === 'external-links' && !fs.existsSync(path.join(root, process.env.OUT_DIR || 'dist'))) { lines.push('⚠️ external links: skipped (run `npm run build` first)'); continue; }
  const p = sh('node', [path.join('scripts/checks', `${name}.mjs`)]);
  if (p.status !== 0) failed = true;
  lines.push(`${p.status === 0 ? '✅' : '❌'} ${name} (details: reports/${name}.md)`);
}

// 3) live smoke test of the key routes (public pages only, no admin calls)
if (process.env.SMOKE !== '0') {
  const site = (process.env.SITE_URL || 'https://claude-coding.bleedingdebts316.workers.dev').replace(/\/$/, '');
  const routes = ['/', '/en/', '/en/music/', '/en/news/', '/play/', '/fan/', '/today/', '/health.json', '/version.json'];
  lines.push('', `## Live smoke test (${site})`, '');
  for (const r of routes) {
    try {
      const res = await fetch(site + r, { redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'BD316-maintenance (+https://claude-coding.bleedingdebts316.workers.dev)' } });
      const body = await res.text();
      const okBody = r.endsWith('.json') ? (() => { try { JSON.parse(body); return true; } catch { return false; } })() : /<title[^>]*>[^<]+<\/title>/i.test(body);
      const good = res.ok && okBody;
      if (!good) failed = true;
      lines.push(`${good ? '✅' : '❌'} ${r}: ${res.status}${okBody ? '' : ' (unexpected content)'}`);
    } catch (e) { failed = true; lines.push(`❌ ${r}: ${String(e?.message || e).slice(0, 80)}`); }
  }
}

lines.push('', failed ? '**Result: needs attention (see ❌ above).**' : '**Result: all clear.**');
fs.writeFileSync(path.join(reportDir, 'maintenance.md'), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
process.exit(failed ? 1 : 0);
