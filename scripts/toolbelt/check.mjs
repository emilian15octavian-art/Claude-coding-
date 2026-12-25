#!/usr/bin/env node
// Installs and really tests every tool DIP gave us. No AI, no tokens.
//   node scripts/toolbelt/check.mjs [--install] [--heavy] [--only id,id] [--write] [--brief] [--links]
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpus, homedir, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const T = process.env.TOOLBELT_HOME || join(homedir(), '.local/share/toolbelt');
const B = join(homedir(), '.local/bin');
const STATE = join(T, 'state.json');
const args = process.argv.slice(2), has = (f) => args.includes(f);
const { tools } = JSON.parse(readFileSync(join(ROOT, 'scripts/toolbelt/tools.json'), 'utf8'));

if (has('--links')) { // every link in the catalog must have a row here, so nothing stays "vetted" only
  const norm = (u) => u.replace(/^https?:\/\/(www\.)?/, '').split(/[?#]/)[0].replace(/\/$/, '').toLowerCase();
  const known = new Set(tools.flatMap((t) => [t.link, ...(t.also || [])]).map(norm));
  const links = readFileSync(join(ROOT, 'pc-brain/CATALOG.md'), 'utf8').match(/https?:\/\/[^\s)>\]|`"]+/g) || [];
  const missing = [...new Set(links.map(norm))].filter((l) => !known.has(l));
  console.log(missing.length ? `❌ No row in tools.json: ${missing.join(', ')}` : `✅ all ${new Set(links.map(norm)).size} links have a row`);
  process.exit(missing.length ? 1 : 0);
}
if (has('--brief')) { // one line at session start: reads the last result, runs nothing
  if (!existsSync(STATE)) console.log('[toolbelt] tools not installed in this chat yet: node scripts/toolbelt/check.mjs --install --only <id> (ids: scripts/toolbelt/tools.json)');
  else {
    const s = Object.entries(JSON.parse(readFileSync(STATE, 'utf8')));
    const bad = s.filter(([, v]) => !v.ok).map(([k]) => k);
    console.log(`[toolbelt] ${s.length - bad.length}/${s.length} tools work here${bad.length ? `; broken: ${bad.join(', ')}` : ''}`);
  }
  const git = (...a) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf8', timeout: 6000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  git('fetch', '-q', 'origin', 'main');
  const n = Number(git('rev-list', '--count', 'HEAD..origin/main').stdout);
  if (n) console.log(`[toolbelt] this chat's copy is ${n} commits behind main: git pull, or new skills and tools are missing`);
  process.exit(0);
}

const only = has('--only') ? (args[args.indexOf('--only') + 1] || '').split(',') : null;
if (only) for (const id of only) if (!tools.some((t) => t.id === id)) { console.error(`Unknown tool: ${id}`); process.exit(2); }
const run = tools.filter((t) => (only ? only.includes(t.id) && ['cloud', 'heavy'].includes(t.tier) : t.tier === 'cloud' || (has('--heavy') && t.tier === 'heavy')));
mkdirSync(join(T, 'npm'), { recursive: true }); mkdirSync(B, { recursive: true });
const W = mkdtempSync(join(tmpdir(), 'toolbelt-'));
const env = { ...process.env, ROOT, T, B, W, N: join(T, 'npm/node_modules/.bin'), APK: join(T, 'test.apk'), PATH: `${B}:${process.env.PATH}` };
const sh = (cmd, extra = {}) => new Promise((res) => {
  const p = spawn('bash', ['-c', cmd], { env: { ...env, ...extra }, cwd: W, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let out = '';
  const kill = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch {} };
  const t = setTimeout(() => { out += ' timed out'; kill(); }, 600000);
  p.stdout.on('data', (d) => { out = (out + d).slice(-4000); }); p.stderr.on('data', (d) => { out = (out + d).slice(-4000); });
  p.on('close', (code) => { clearTimeout(t); kill(); res({ ok: code === 0, out: out.trim() }); });
});
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const fetchFile = async (url, sum, to) => {
  if (existsSync(to) && sha(to) === sum) return { ok: true };
  const r = await sh(`curl -fsSL --retry 3 -m 500 -o '${to}' '${url}'`);
  if (!r.ok) return r;
  if (sha(to) !== sum) { rmSync(to); return { ok: false, out: 'wrong checksum, refused' }; }
  return { ok: true };
};
// A real MCP test: start the server, shake hands, ask for its tools.
const mcp = (cmd) => new Promise((res) => {
  const p = spawn('bash', ['-c', `exec ${cmd}`], { env, cwd: W });
  let buf = '', err = '', done = false;
  const end = (ok, out) => { if (!done) { done = true; clearTimeout(t); p.kill(); res({ ok, out }); } };
  const t = setTimeout(() => end(false, `no answer in 60 s ${err}`), 60000);
  const send = (o) => p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...o })}\n`);
  p.stdin.on('error', () => {}); p.on('error', (e) => end(false, e.message)); p.on('exit', () => end(false, `stopped ${err}`));
  p.stderr.on('data', (d) => { err = (err + d).slice(-400); });
  p.stdout.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.id === 1) { send({ method: 'notifications/initialized' }); send({ id: 2, method: 'tools/list', params: {} }); }
      if (m.id === 2) { const n = m.result?.tools?.length || 0; end(n > 0, `${n} tools`); }
    }
  });
  send({ id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'toolbelt', version: '1' } } });
});

if (has('--install')) {
  const a = await fetchFile('https://raw.githubusercontent.com/androguard/androguard/master/tests/data/APK/TestActivity.apk', '3bb32dd50129690bce850124ea120aa334e708eaa7987cf2329fd1ea0467a0eb', env.APK);
  if (!a.ok) console.log('⚠ test app not downloaded', a.out);
  if (!existsSync(join(T, 'py'))) await sh('uv venv -q --python 3.12 $T/py');
}
const results = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {};
// npm packages share one folder, so they go in together, once.
const npm = run.filter((t) => t.npm).map((t) => t.npm);
const npmDone = has('--install') && npm.length ? sh(`npm i --prefix $T/npm --ignore-scripts --no-audit --no-fund --silent ${npm.join(' ')}`) : Promise.resolve({ ok: true, out: '' });
const one = async (t) => {
  let r = { ok: true, out: '' }, stage = 'install';
  if (t.npm) r = await npmDone;
  if (r.ok && has('--install')) {
    let F = '';
    if (t.url) { F = join(T, t.url.split('/').pop()); r = await fetchFile(t.url, t.sha256, F); }
    if (r.ok && t.install) r = await sh(t.install, { F });
  }
  if (r.ok) { stage = 'test'; r = t.mcp ? await mcp(t.mcp) : await sh(t.test); }
  results[t.id] = { ok: r.ok, date: new Date().toISOString().slice(0, 10), ...(r.ok ? {} : { stage, error: r.out.slice(-300) }) };
  console.log(`${r.ok ? '✅' : '❌'} ${t.id}${r.ok ? '' : ` (${stage}): ${r.out.slice(-300)}`}`);
};
const queue = [...run];
await Promise.all(Array.from({ length: Math.max(2, Math.min(4, cpus().length)) }, async () => { while (queue.length) await one(queue.shift()); }));
rmSync(W, { recursive: true, force: true });
writeFileSync(STATE, JSON.stringify(results, null, 1));

if (has('--write')) {
  const links = (t) => [t.link, ...(t.also || [])].map((l) => `[${l.replace(/^https?:\/\//, '').replace(/^github\.com\//, '').replace(/\/$/, '').slice(0, 45)}](${l})`).join(', ');
  const st = (t) => ['cloud', 'heavy'].includes(t.tier)
    ? results[t.id] ? (results[t.id].ok ? `✅ Works, tested ${results[t.id].date}` : `❌ Broken: ${results[t.id].stage}`) : '⏳ Not tested'
    : { pc: "🖥 DIP's PC or phone, not tested", read: '📖 Nothing to install', out: '🚫 Left out' }[t.tier];
  const rows = tools.map((t) => `| ${t.id} | ${links(t)} | ${st(t)} | ${t.why || t.limit || ''} |`);
  writeFileSync(join(ROOT, 'docs/TOOLBELT.md'), `# Toolbelt: every link DIP gave, and whether it really works\n\nWritten by \`node scripts/toolbelt/check.mjs\`; don't edit by hand. "Works" means it was installed and passed a real test on a cloud machine.\n\nInstall one: \`node scripts/toolbelt/check.mjs --install --only <id>\`. Install all: \`--install\` (add \`--heavy\` for the big ones).\n\n| Tool | Link | State | Note |\n|---|---|---|---|\n${rows.join('\n')}\n`);
}
const bad = run.filter((t) => !results[t.id].ok);
console.log(`${run.length - bad.length}/${run.length} work`);
process.exit(bad.length ? 1 : 0);
