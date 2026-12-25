// `npm run doctor`: the daily autopilot round for bad code, broken configuration and dead connections.
// Zero AI tokens, read-only: it changes no code and writes no live data. The daily scheduled Claude session runs it
// first and fixes what it reports on the work branch (through the integrity gate); people can run it any time.
//   1. Code: integrity gate (anti-sabotage + lint + security), worker simulation, workerd runtime (catches code that
//      works in Node but crashes on Cloudflare, like the JSON-import cron crash of 4 Dec 2026).
//   2. Configuration: every JSON config parses, hook scripts named in .claude/settings.json exist, wrangler.jsonc
//      keeps its cron, KV, D1 and main entry, no secrets or .env files are tracked, no code-host CI files.
//   3. Connections: live /version.json answers and matches main (or says how far behind), key routes answer 200,
//      GitLab/Codeberg branch heads agree (public APIs, no token).
// Writes reports/doctor.md (short) and exits 1 when something needs attention. DOCTOR_LIVE=0 skips step 3.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { reportDir, root } from '../checks/lib.mjs';

// Node's fetch ignores HTTPS_PROXY (cloud sessions): route it through the proxy when one is set
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  process.env.NODE_USE_ENV_PROXY = '1';
  try { const { EnvHttpProxyAgent, setGlobalDispatcher } = await import('undici'); setGlobalDispatcher(new EnvHttpProxyAgent()); } catch (e) { console.error(`doctor: proxy dispatcher unavailable (${e.message}); live checks may fail`); }
}

const LIVE = 'https://claude-coding.bleedingdebts316.workers.dev';
const out = [];
const problems = [];
const ok = (area, text) => out.push(`- ✅ ${area}: ${text}`);
const bad = (area, text, fix) => { problems.push(`${area}: ${text}`); out.push(`- ❌ ${area}: ${text}${fix ? `\n  - Fix: ${fix}` : ''}`); };
const sh = (cmd, args, timeout = 15 * 6e4) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout, maxBuffer: 64 << 20 });
const lastHeading = (s) => (String(s).match(/^## .*$/gm) ?? []).pop() ?? '';

// ---------- 1) code ----------
const gate = sh('bash', ['.claude/tools/integrity-check.sh']);
if (gate.status === 0) ok('code', 'integrity gate passed (no shortcuts in changed lines, lint, security)');
else bad('code', `integrity gate failed: ${(gate.stdout + gate.stderr).split('\n').filter((l) => /❌|Blocked|Flagged/.test(l)).slice(0, 3).join(' · ') || `exit ${gate.status}`}`, 'run bash .claude/tools/integrity-check.sh and fix the named line');
for (const c of ['worker', 'runtime']) {
  const r = sh('npm', ['run', '-s', `check:${c}`]);
  const head = lastHeading(r.stdout);
  if (r.status === 0) ok('code', head.replace(/^## ✅ /, '') || `check:${c} passed`);
  else bad('code', `check:${c} failed: ${(r.stdout.split('\n').find((l) => /^- /.test(l)) || head || `exit ${r.status}`).slice(0, 200)}`, `npm run check:${c}`);
}

// ---------- 2) configuration ----------
const tracked = sh('git', ['ls-files']).stdout.split('\n').filter(Boolean);
const jsonFiles = tracked.filter((f) => /\.json$/.test(f) && !f.startsWith('graphify-out/') && !f.includes('node_modules/') && fs.existsSync(path.join(root, f)));
const broken = jsonFiles.filter((f) => { try { JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); return false; } catch { return true; } });
if (broken.length) bad('config', `JSON that does not parse: ${broken.slice(0, 5).join(', ')}`, 'fix the syntax (a stray comma or quote)');
else ok('config', `${jsonFiles.length} JSON files parse`);
try {
  const settings = JSON.parse(fs.readFileSync(path.join(root, '.claude/settings.json'), 'utf8'));
  const cmds = Object.values(settings.hooks ?? {}).flat().flatMap((h) => h.hooks ?? []).map((h) => String(h.command ?? ''));
  const missing = cmds.flatMap((c) => [...c.matchAll(/\$CLAUDE_PROJECT_DIR\/([^"'\s]+)/g)].map((m) => m[1])).filter((p) => !fs.existsSync(path.join(root, p)));
  if (missing.length) bad('config', `hook scripts named in .claude/settings.json are missing: ${[...new Set(missing)].join(', ')}`, 'restore the file or remove the hook entry');
  else ok('config', `${cmds.length} hook commands point at files that exist`);
} catch (e) { bad('config', `.claude/settings.json unreadable (${e.message})`); }
const wr = fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
const need = { 'main entry': /"main"\s*:\s*"\.\/worker\/index\.js"/, 'cron': /"crons"\s*:/, 'KV WALL': /"binding"\s*:\s*"WALL"/, 'D1 DB': /"binding"\s*:\s*"DB"/ };
const lost = Object.entries(need).filter(([, re]) => !re.test(wr)).map(([k]) => k);
if (lost.length) bad('config', `wrangler.jsonc lost: ${lost.join(', ')}`, 'restore it from git history; the live worker depends on it');
else ok('config', 'wrangler.jsonc keeps main, cron, KV and D1');
const secretish = tracked.filter((f) => /(^|\/)\.env(\.|$)|\.pem$|\.key$|credentials\.json$|settings\.local\.json$/.test(f) && !/\.example$/.test(f));
if (secretish.length) bad('config', `secret-looking files are tracked: ${secretish.join(', ')}`, 'git rm --cached them, rotate the secret, add to .gitignore');
else ok('config', 'no .env, key or credential files tracked');
const ci = tracked.filter((f) => /^\.gitlab-ci\.yml$|^\.github\/workflows\/|^\.woodpecker|^\.forgejo\/workflows\//.test(f));
if (ci.length) bad('config', `code-host CI files present (banned): ${ci.join(', ')}`, 'remove them; automation runs through the worker cron and scheduled sessions');
else ok('config', 'no code-host CI files');

// ---------- 3) connections ----------
const get = async (url, ms = 15000) => { const t = Date.now(); const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'bd316-doctor' } }); return { r, ms: Date.now() - t }; };
if (process.env.DOCTOR_LIVE !== '0') {
  const head = sh('git', ['rev-parse', '--short', 'HEAD']).stdout.trim();
  let live = '';
  try {
    const { r } = await get(`${LIVE}/version.json`);
    const v = await r.json();
    live = v.short;
    const mainSha = (sh('git', ['ls-remote', 'gitlab', 'refs/heads/main']).stdout.split(/\s/)[0] || '').slice(0, 7);
    if (mainSha && !String(v.commit).startsWith(mainSha)) bad('connection', `live site runs ${v.short} but GitLab main is ${mainSha}`, 'check Cloudflare Workers Builds for a failed or queued build');
    else ok('connection', `live site answers, version ${v.short}${mainSha ? ' = main' : ''} (work branch ${head})`);
  } catch (e) { bad('connection', `live /version.json unreachable (${e.message})`, 'open the site; check Cloudflare status and the last deploy'); }
  const routes = ['/', '/en/', '/palace/', '/en/music/', '/play/', '/fan/', '/admin/', '/rss.xml', '/feed.xml', '/llms.txt', '/api/launch'];
  const fails = [];
  for (const p of routes) {
    try { const { r, ms } = await get(`${LIVE}${p}`); if (r.status !== 200) fails.push(`${p} ${r.status}`); else if (ms > 8000) fails.push(`${p} slow ${ms} ms`); } catch (e) { fails.push(`${p} ${e.name}`); }
  }
  if (fails.length) bad('connection', `routes not healthy: ${fails.join(', ')}`, 'node scripts/tools/live-audit.mjs for details');
  else ok('connection', `${routes.length} key routes answer 200`);
  // the band's own domain (bought 9 Dec 2026): apex and www must serve the same build, and search engines must be
  // pointed at it (robots.txt sitemap line, canonical link on the English home page)
  const domainFails = [];
  for (const host of ['https://bleedingdebts316.com', 'https://www.bleedingdebts316.com']) {
    try {
      const v = await (await get(`${host}/version.json`)).r.json();
      if (live && v.short !== live) domainFails.push(`${host} runs ${v.short}, workers.dev runs ${live}`);
    } catch (e) { domainFails.push(`${host} unreachable (${e.name})`); }
  }
  try {
    const robots = await (await get('https://bleedingdebts316.com/robots.txt')).r.text();
    if (!/Sitemap: https:\/\/bleedingdebts316\.com\//.test(robots)) domainFails.push('robots.txt does not point search engines at the bleedingdebts316.com sitemap');
    const home = await (await get('https://bleedingdebts316.com/en/')).r.text();
    if (!/rel="canonical" href="https:\/\/bleedingdebts316\.com\//.test(home)) domainFails.push('/en/ canonical link is not on bleedingdebts316.com');
  } catch (e) { domainFails.push(`search-engine files unreadable (${e.name})`); }
  // Google rules (no cloaking): Googlebot and a phone browser must get the same status, the same canonical and no
  // noindex header on public pages. A difference here is what earns a manual action or a silent demotion.
  const UA = { bot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', phone: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36' };
  for (const p of ['/en/', '/ro/', '/en/music/', '/play/']) {
    try {
      const seen = {};
      for (const [who, ua] of Object.entries(UA)) {
        const r = await fetch(`https://bleedingdebts316.com${p}`, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': ua } });
        const body = await r.text();
        seen[who] = { status: r.status, canon: (body.match(/rel="canonical" href="([^"]+)"/) ?? [])[1] ?? '', noindex: /noindex/i.test(r.headers.get('x-robots-tag') ?? '') };
      }
      if (seen.bot.status !== seen.phone.status || seen.bot.canon !== seen.phone.canon) domainFails.push(`${p} differs for Googlebot (${seen.bot.status}, ${seen.bot.canon}) and people (${seen.phone.status}, ${seen.phone.canon})`);
      if (seen.bot.noindex) domainFails.push(`${p} sends X-Robots-Tag noindex`);
    } catch (e) { domainFails.push(`${p} Googlebot comparison failed (${e.name})`); }
  }
  if (domainFails.length) bad('connection', `own domain:${domainFails.join('; ')}`, 'Cloudflare → Workers & Pages → claude-coding → Domains & Routes; or deploy the branch that moved canonical links');
  else ok('connection', 'bleedingdebts316.com and www serve the live build; robots + canonical point search engines at it');
  try {
    const sha = async (u, pick) => {
      const body = await (await get(u)).r.text();
      // Codeberg answers its IP block with plain text, not JSON: say so instead of a parse error.
      if (/IP address has been blocked/i.test(body)) throw new Error('Codeberg blocks this machine\'s IP; the mirror cannot be read or pushed from here (DIP: push main to Codeberg from his PC)');
      return pick(JSON.parse(body));
    };
    const cb = await sha('https://codeberg.org/api/v1/repos/d8one096/bleedingdebts316-website/branches/main', (j) => j.commit?.id);
    const gl = (sh('git', ['ls-remote', 'gitlab', 'refs/heads/main']).stdout.split(/\s/)[0] || '');
    if (!cb || !gl) bad('connection', `Codeberg/GitLab main unreadable (codeberg ${cb ? 'ok' : 'missing'}, gitlab ${gl ? 'ok' : 'missing'})`, 'check the mirror repo path in worker/mesh.js and git remotes');
    else if (cb !== gl) bad('connection', `Codeberg mirror main ${cb.slice(0, 7)} ≠ GitLab main ${gl.slice(0, 7)}`, 'git push codeberg main');
    else ok('connection', 'GitLab and Codeberg main agree');
  } catch (e) { bad('connection', `Codeberg/GitLab comparison failed (${e.message})`); }
} else out.push('- ⏭️ connection: skipped (DOCTOR_LIVE=0)');

const report = [`# Doctor round`, '', `Run: ${new Date().toISOString()}`, '', problems.length ? `**${problems.length} problem(s)**` : '**All clear**', '', ...out, ''].join('\n');
fs.mkdirSync(reportDir, { recursive: true });
fs.writeFileSync(path.join(reportDir, 'doctor.md'), report);
console.log(problems.length ? `DOCTOR: ${problems.length} problem(s)\n${problems.map((p) => `- ${p}`).join('\n')}` : 'DOCTOR: all clear');
process.exit(problems.length ? 1 : 0);
