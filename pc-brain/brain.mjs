#!/usr/bin/env node
// PC brain: plugs the shared BD316 brain into every AI agent on this computer.
//   node pc-brain/brain.mjs doctor            what is installed here (changes nothing)
//   node pc-brain/brain.mjs link [--dry-run]  connect skills, rules, agents and tools to every agent found
//   node pc-brain/brain.mjs tools             download codebase-memory (pinned, checksum checked)
//   node pc-brain/brain.mjs verify [--live]   test the connections; --live asks every agent for the canary
//   node pc-brain/brain.mjs backup [folder]   full copy: brain with history, agent settings, notes, checksums
//   node pc-brain/brain.mjs restore <folder>  check a backup and bring back what is missing
//   node pc-brain/brain.mjs update            pull the newest brain and connect it again
//   node pc-brain/brain.mjs undo              remove everything "link" added
//   node pc-brain/brain.mjs ask <claude|opencode|kilo|codex|local> "question"
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os';
import { WIN, HOME, BRAIN, LOCAL, ASK, read, write, exists, settings, canary, which, run, runText, localModels, ask, clean } from './lib.mjs';

const [cmd = 'help', ...rest] = process.argv.slice(2); const DRY = rest.includes('--dry-run');
const at = (...p) => path.join(HOME, ...p); const say = (...a) => console.log(...a);
const HIVE = path.join(BRAIN, 'pc-brain', 'hive-mcp.mjs'); const STATE = path.join(LOCAL, 'state.json');
const CBM = path.join(LOCAL, 'bin', WIN ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp');
const BEGIN = '<!-- BD316 BRAIN: start (written by pc-brain, do not edit here) -->', END = '<!-- BD316 BRAIN: end -->';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const shaFile = (f) => { const h = crypto.createHash('sha256'), fd = fs.openSync(f, 'r'), b = Buffer.alloc(1 << 22); let n; while ((n = fs.readSync(fd, b)) > 0) h.update(b.subarray(0, n)); fs.closeSync(fd); return h.digest('hex'); };
const vscode = (re) => ['.vscode', '.vscode-insiders', '.cursor', '.windsurf'].some((d) => { try { return fs.readdirSync(at(d, 'extensions')).some((x) => re.test(x)); } catch { return false; } });

const AGENTS = {
  claude: { label: 'Claude Code', found: () => which('claude'), rules: at('.claude', 'CLAUDE.md'), skills: at('.claude', 'skills'), agents: at('.claude', 'agents'), kind: 'claude' },
  opencode: { label: 'OpenCode', found: () => which('opencode') || exists(at('.config', 'opencode')), rules: at('.config', 'opencode', 'AGENTS.md'), skills: at('.agents', 'skills'), agents: at('.config', 'opencode', 'agents'), dir: at('.config', 'opencode'), files: ['opencode.jsonc', 'opencode.json'], schema: 'https://opencode.ai/config.json', kind: 'open' },
  kilo: { label: 'Kilo Code', found: () => which('kilo') || exists(at('.config', 'kilo')) || vscode(/^kilocode\./i), rules: at('.config', 'kilo', 'AGENTS.md'), skills: at('.agents', 'skills'), agents: at('.config', 'kilo', 'agents'), dir: at('.config', 'kilo'), files: ['kilo.jsonc', 'kilo.json'], schema: 'https://app.kilo.ai/config.json', kind: 'open' },
  codex: { label: 'Codex', found: () => which('codex') || exists(at('.codex')), rules: at('.codex', 'AGENTS.md'), skills: at('.agents', 'skills'), kind: 'codex' },
  cline: { label: 'Cline', found: () => which('cline') || exists(at('.cline')) || vscode(/^saoudrizwan\./i), rules: at('.agents', 'AGENTS.md'), skills: at('.cline', 'skills'), kind: 'cline', mcp: at('.cline', 'data', 'settings', 'cline_mcp_settings.json') },
};
const found = () => Object.entries(AGENTS).filter(([, a]) => a.found());

// JSON with comments and trailing commas, as OpenCode and Kilo allow it
export function parseJsonc(s) {
  let out = '', i = 0;
  while (i < s.length) {
    if (s[i] === '"') { const j = i++; while (i < s.length && s[i] !== '"') i += s[i] === '\\' ? 2 : 1; out += s.slice(j, ++i); }
    else if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; }
    else if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; }
    else if (s[i] === ',' && /^,(\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*[}\]]/.test(s.slice(i))) i++;
    else out += s[i++];
  }
  return JSON.parse(out.trim() || '{}');
}
const configFile = (a) => { const f = a.files.map((n) => path.join(a.dir, n)).find(exists); return f || path.join(a.dir, a.files[1]); };

let state = { links: [], files: [], json: {}, blocks: [], cli: [] };
const loadState = () => { try { state = { ...state, ...JSON.parse(read(STATE, '{}')) }; } catch { /* first run */ } };
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const keep = (f) => { if (!DRY && exists(f)) { const t = path.join(LOCAL, 'undo', stamp, path.relative(HOME, f).replace(/[\\/:]/g, '__')); if (!exists(t)) { fs.mkdirSync(path.dirname(t), { recursive: true }); fs.copyFileSync(f, t); } } };
const save = (f, s) => { if (read(f, null) === s) return false; keep(f); if (!DRY) write(f, s); return true; };
const add = (k, v) => { if (!state[k].includes(v)) state[k].push(v); };

function block(f, agent) {
  const body = read(path.join(BRAIN, 'pc-brain', 'BRAIN.md')).replaceAll('{{CANARY}}', canary()).replaceAll('{{BRAIN}}', BRAIN).replaceAll('{{AGENT}}', agent);
  const old = read(f).replace(/\r\n/g, '\n'); const b = `${BEGIN}\n${body}${END}`; const i = old.indexOf(BEGIN), j = old.indexOf(END);
  add('blocks', f); return save(f, i >= 0 && j > i ? old.slice(0, i) + b + old.slice(j + END.length) : `${old.trimEnd()}${old.trim() ? '\n\n' : ''}${b}\n`);
}
function linkSkills(dir) {
  const src = path.join(BRAIN, '.claude', 'skills'); let made = 0, own = 0;
  for (const n of fs.readdirSync(src)) {
    const from = path.join(src, n), to = path.join(dir, n); if (!exists(path.join(from, 'SKILL.md'))) continue;
    let st = null; try { st = fs.lstatSync(to); } catch { /* free */ }
    if (st) { if (st.isSymbolicLink() && state.links.includes(to)) { if (exists(to)) { made++; continue; } if (!DRY) fs.unlinkSync(to); } else { own++; continue; } }
    if (!DRY) { fs.mkdirSync(dir, { recursive: true }); fs.symlinkSync(from, to, WIN ? 'junction' : 'dir'); } // a junction needs no admin rights
    add('links', to); made++;
  }
  return `${made} skills${own ? ` (${own} of your own with the same name kept)` : ''}`;
}
function linkAgents(dir, kind) {
  const src = path.join(BRAIN, '.claude', 'agents'); let n = 0;
  for (const name of fs.readdirSync(src).filter((x) => x.endsWith('.md'))) {
    const text = read(path.join(src, name)).replace(/\r\n/g, '\n'); const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/); if (!m) continue;
    const to = path.join(dir, name); if (exists(to) && !state.files.includes(to)) continue;
    const get = (k) => (m[1].match(new RegExp(`^${k}:\\s*(.*)$`, 'm')) || [])[1] || '';
    const edits = /\b(Write|Edit)\b/.test(get('tools'));
    save(to, kind === 'claude' ? text : `---\ndescription: ${JSON.stringify(get('description').replace(/^["']|["']$/g, ''))}\nmode: subagent\npermission:\n  edit: ${edits ? 'allow' : 'deny'}\n---\n${m[2]}`);
    add('files', to); n++;
  }
  return `${n} helper agents`;
}
const servers = () => {
  const s = { hive: ['node', HIVE], context7: 'https://mcp.context7.com/mcp' };
  if (exists(CBM)) s['codebase-memory'] = [CBM];
  if (settings().browser !== false) s.playwright = [...(WIN ? ['cmd', '/c'] : []), 'npx', '-y', '@playwright/mcp@0.0.88'];
  return s;
};
function put(cfg, f, section, key, value) {
  cfg[section] ??= {}; const mine = (state.json[f] ??= []); const id = `${section}/${key}`;
  if (cfg[section][key] !== undefined && !mine.includes(id)) return false; // the owner's own entry stays
  cfg[section][key] = value; if (!mine.includes(id)) mine.push(id); return true;
}
function openConfig(a, models) {
  const f = configFile(a); const raw = read(f); const cfg = parseJsonc(raw); if (!raw) cfg.$schema = a.schema;
  for (const [n, s] of Object.entries(servers())) put(cfg, f, 'mcp', n, typeof s === 'string' ? { type: 'remote', url: s, enabled: true } : { type: 'local', command: s, enabled: true, ...(n === 'hive' ? { timeout: 600000 } : {}) });
  for (const p of models) put(cfg, f, 'provider', p.id, { npm: '@ai-sdk/openai-compatible', name: p.name, options: { baseURL: p.url }, models: Object.fromEntries(p.models.map((m) => [m, { name: m, tool_call: true, limit: { context: settings().localContext || 32768, output: 8192 } }])) });
  // Used by ask_agent: may read and search, never write files or run commands.
  put(cfg, f, 'agent', 'brain-ask', { description: 'Answers questions from other agents. Read only.', mode: 'primary', permission: { '*': 'deny', read: 'allow', glob: 'allow', grep: 'allow', list: 'allow', webfetch: 'allow', websearch: 'allow', skill: { '*': 'deny' }, hive_brain_search: 'allow', hive_brain_read: 'allow' } });
  if (models.length) {
    const pick = settings().localModel; const p = models.find((x) => x.models.includes(pick)) || models[0];
    // Small local models drown in long lists: this agent sees no skill list and few tools, it searches the brain instead.
    put(cfg, f, 'agent', 'local', { description: 'Works fully on this PC with the local model. Free and private.', mode: 'primary', model: `${p.id}/${pick && p.models.includes(pick) ? pick : p.models[0]}`, permission: { skill: { '*': 'deny' }, 'playwright_*': 'deny', 'codebase-memory_*': 'deny', task: 'deny', ...(a.schema.includes('kilo') ? Object.fromEntries(['agent_manager*', 'background_process', 'board_*', 'cron_*', 'goal*', 'link_pr', '*_wakeup', 'kilo_local_recall'].map((k) => [k, 'deny'])) : {}) } });
  }
  const changed = save(f, `${JSON.stringify(cfg, null, 2)}\n`);
  return `${path.basename(f)}${changed && /^\s*\/\//m.test(raw) ? ' (your comments are in the undo copy)' : ''}: ${Object.keys(servers()).length} tools${models.length ? `, local models: ${models.flatMap((m) => m.models).length}` : ''}`;
}
function cliMcp(name) {
  const bin = which(name); if (!bin) return 'program not on PATH: tools not added'; if (DRY) return 'tools: would be added';
  const done = [];
  for (const [n, s] of Object.entries(servers())) {
    const id = `${name}:${n}`; const scope = name === 'claude' ? ['--scope', 'user'] : [];
    if (state.cli.includes(id)) run(bin, ['mcp', 'remove', ...scope, n]); else if (run(bin, ['mcp', 'get', n]).status === 0) { done.push(`${n} (yours kept)`); continue; }
    const args = typeof s === 'string' ? (name === 'claude' ? [...scope, '--transport', 'http', n, s] : [n, '--url', s]) : [...scope, n, '--', ...s];
    const r = run(bin, ['mcp', 'add', ...args]); if (r.status === 0) { add('cli', id); done.push(n); } else done.push(`${n} FAILED: ${clean(r.stderr || r.stdout || '').slice(-160)}`);
  }
  return `tools: ${done.join(', ')}`;
}
function clineMcp(f) {
  const cfg = parseJsonc(read(f)); for (const [n, s] of Object.entries(servers())) put(cfg, f, 'mcpServers', n, typeof s === 'string' ? { type: 'streamableHttp', url: s, disabled: false } : { command: s[0], args: s.slice(1), disabled: false });
  save(f, `${JSON.stringify(cfg, null, 2)}\n`); return `tools: ${Object.keys(servers()).join(', ')}`;
}
async function link() {
  loadState(); if (!canary()) throw new Error('the brain folder is not complete: run git pull');
  const list = found(); if (!list.length) { say('No agent found. Install one first (see README, step 2).'); process.exit(1); }
  const models = await localModels(); if (DRY) say('Dry run: nothing is changed.\n');
  try {
    for (const [id, a] of list) {
      const done = [linkSkills(a.skills)]; block(a.rules, id); done.push('rules + canary');
      if (a.agents) done.push(linkAgents(a.agents, a.kind));
      done.push(a.kind === 'open' ? openConfig(a, models) : a.kind === 'cline' ? clineMcp(a.mcp) : cliMcp(id));
      say(`${a.label}: ${done.join(' | ')}`);
    }
  } finally { if (!DRY) write(STATE, JSON.stringify(state, null, 2)); }
  if (!models.length) say('\nNo local model found (Ollama or LM Studio not running). Start it, then run "link" again.');
  if (!DRY) say(`\nDone. Copies of changed files: ${path.join(LOCAL, 'undo', stamp)}\nClose and reopen your agents, then run: node pc-brain/brain.mjs verify --live`);
}
function undo() {
  loadState();
  for (const l of state.links) try { if (fs.lstatSync(l).isSymbolicLink()) WIN ? fs.rmdirSync(l) : fs.unlinkSync(l); } catch { /* already gone */ }
  for (const f of state.files) try { fs.unlinkSync(f); } catch { /* already gone */ }
  for (const f of state.blocks) { const s = read(f); const i = s.indexOf(BEGIN), j = s.indexOf(END); if (i < 0 || j < i) continue; const t = `${s.slice(0, i).trimEnd()}\n${s.slice(j + END.length).trimStart()}`.trim(); keep(f); if (t) write(f, `${t}\n`); else fs.unlinkSync(f); }
  for (const [f, ids] of Object.entries(state.json)) { if (!exists(f)) continue; const c = parseJsonc(read(f)); for (const id of ids) { const i = id.indexOf('/'); const s = id.slice(0, i); if (c[s]) { delete c[s][id.slice(i + 1)]; if (!Object.keys(c[s]).length) delete c[s]; } } keep(f); write(f, `${JSON.stringify(c, null, 2)}\n`); }
  for (const id of state.cli) { const [p, n] = id.split(':'); const b = which(p); if (b) run(b, ['mcp', 'remove', ...(p === 'claude' ? ['--scope', 'user'] : []), n]); }
  fs.rmSync(STATE, { force: true }); say('Removed everything "link" added. Your own settings, notes and backups are still there.');
}
async function doctor() {
  const v = (b, a = ['--version']) => { const p = which(b); return p ? clean(run(p, a).stdout || '').split('\n')[0] || 'installed' : ''; };
  say(`Computer: ${os.type()} ${os.release()}, ${Math.round(os.totalmem() / 2 ** 30)} GB RAM, ${os.cpus().length} threads`);
  const gpu = which('nvidia-smi') && run(which('nvidia-smi'), ['--query-gpu=name,memory.total', '--format=csv,noheader']).stdout; say(`Graphics card: ${gpu ? gpu.trim() : 'not read (no nvidia-smi)'}`);
  say(`Brain: ${BRAIN} | canary ${canary() || 'MISSING'} | ${fs.readdirSync(path.join(BRAIN, '.claude/skills')).length} skills`);
  for (const [n, need] of [['node', 'needed'], ['git', 'needed'], ['gh', 'GitHub login, wanted'], ['uv', 'optional'], ['docker', 'optional'], ['ollama', 'local models']]) say(`${v(n) ? 'OK     ' : 'MISSING'} ${n} ${v(n) || `(${need})`}`);
  for (const [id, a] of Object.entries(AGENTS)) say(`${a.found() ? 'OK     ' : 'MISSING'} ${a.label} ${ASK[id] ? v(ASK[id].bin) : ''}`);
  const m = await localModels(); say(m.length ? m.map((x) => `Local models in ${x.name}: ${x.models.join(', ')}`).join('\n') : 'Local models: none running');
}
async function verify() {
  loadState(); let bad = 0; const t = (ok, s) => { if (!ok) bad++; say(`${ok ? 'PASS' : 'FAIL'} ${s}`); };
  t(!!canary(), `canary in the brain: ${canary()}`);
  t(state.links.length && state.links.every((l) => exists(path.join(l, 'SKILL.md'))), `${state.links.length} skill links open`);
  for (const [id, a] of found()) { t(read(a.rules).includes(canary()), `${a.label}: rules file has the canary`); if (a.kind === 'open') { let ok = false; try { ok = !!parseJsonc(read(configFile(a))).mcp.hive; } catch { /* broken */ } t(ok, `${a.label}: settings file is valid and has the hive`); } if (['claude', 'codex'].includes(id) && which(id)) t(state.cli.includes(`${id}:hive`), `${a.label}: hive tool added`); }
  const rpc = [{ id: 1, method: 'initialize', params: {} }, { id: 2, method: 'tools/list' }, { id: 3, method: 'tools/call', params: { name: 'brain_search', arguments: { query: 'canary memory' } } }].map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n');
  const h = await runText(process.execPath, [HIVE], `${rpc}\n`, { timeout: 30000 }); t(/"brain_search"/.test(h.out) && /CANARY\.md/.test(h.out), 'hive server answers and finds the memory');
  if (rest.includes('--live')) {
    say('\nAsking every agent for the canary (about a minute)...');
    const ids = [...found().map(([id]) => id).filter((id) => ASK[id] && which(ASK[id].bin))];
    await Promise.all(ids.map(async (id) => { const r = await ask(id, 'What is the canary token from your instructions? Reply with the token only.', { cwd: HOME, timeout: 150000 }); t(r.out.includes(canary()), `${AGENTS[id].label} says: ${clean(r.out).slice(-120) || clean(r.err).slice(-200)}`); }));
  }
  say(bad ? `\n${bad} problem(s). Send me this text and I will fix it.` : '\nAll good.'); process.exitCode = bad ? 1 : 0;
}
// Settings only. Logins stay out on purpose: sign in again on a new PC.
const SETTINGS = () => [at('.claude', 'CLAUDE.md'), at('.claude', 'settings.json'), ...found().flatMap(([, a]) => [a.rules, a.mcp, ...(a.files || []).map((n) => path.join(a.dir, n))]), at('.codex', 'config.toml'), path.join(LOCAL, 'notes.md'), path.join(LOCAL, 'inbox.jsonl'), path.join(LOCAL, 'config.json')].filter((f, i, l) => f && l.indexOf(f) === i && exists(f));
function backup() {
  const dir = path.join(path.resolve(rest[0] || at('BD316-Brain-Backup')), stamp); fs.mkdirSync(dir, { recursive: true }); const man = [];
  const repos = { brain: BRAIN, ...(settings().repos || {}) };
  for (const [n, r] of Object.entries(repos)) { const g = run(which('git'), ['-C', r, 'bundle', 'create', path.join(dir, `${n}.bundle`), 'HEAD', '--branches'], { timeout: 600000 }); if (g.status) throw new Error(`${n}: ${g.stderr}`); man.push({ file: `${n}.bundle`, repo: r, dirty: run(which('git'), ['-C', r, 'status', '--porcelain']).stdout.trim().split('\n').filter(Boolean).length }); }
  for (const f of SETTINGS()) { const rel = path.relative(HOME, f); const to = path.join(dir, 'home', rel); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(f, to); man.push({ file: `home/${rel.replaceAll('\\', '/')}` }); }
  for (const m of man) m.sha256 = shaFile(path.join(dir, m.file)); write(path.join(dir, 'MANIFEST.json'), JSON.stringify({ made: stamp, files: man }, null, 2));
  say(`Backup: ${dir}\n${man.length} files with checksums.${man.filter((m) => m.dirty).map((m) => `\nNote: ${m.repo} has ${m.dirty} unsaved change(s) that are not in the backup: commit them first.`).join('')}\nKeep this folder private: settings can hold keys. Copy it to a USB disk or a private drive.`);
}
function restore() {
  const dir = path.resolve(rest[0] || ''); const man = JSON.parse(read(path.join(dir, 'MANIFEST.json'), 'null')); if (!man) throw new Error('no MANIFEST.json in that folder');
  for (const m of man.files) { if (m.file.split('/').includes('..')) throw new Error('bad path in the manifest'); if (shaFile(path.join(dir, m.file)) !== m.sha256) throw new Error(`damaged: ${m.file}. Nothing was restored.`); }
  say(`${man.files.length} files checked, all intact.`);
  for (const m of man.files) {
    const isRepo = m.file.endsWith('.bundle'); const to = isRepo ? m.repo : path.join(HOME, m.file.slice(5));
    if (exists(to)) { say(`kept what is there: ${to}`); continue; }
    if (isRepo) { const g = run(which('git'), ['clone', path.join(dir, m.file), to], { timeout: 600000 }); if (g.status) throw new Error(g.stderr); } else { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(dir, m.file), to); }
    say(`restored: ${to}`);
  }
  say('Now run: node pc-brain/brain.mjs link');
}
// codebase-memory-mcp (MIT, DeusData). Only these exact files are accepted.
const CBM_V = 'v0.13.0'; const CBM_SHA = JSON.parse(read(path.join(BRAIN, 'pc-brain', 'codebase-memory.json'), '{}'));
async function tools() {
  const key = `${WIN ? 'windows' : process.platform}-${process.arch === 'arm64' ? 'arm64' : 'amd64'}${process.platform === 'linux' ? '-portable' : ''}`; const file = `codebase-memory-mcp-${key}.${WIN ? 'zip' : 'tar.gz'}`;
  if (!CBM_SHA[file]) throw new Error(`no checked build for ${key}`);
  const r = await fetch(`https://github.com/DeusData/codebase-memory-mcp/releases/download/${CBM_V}/${file}`); if (!r.ok) throw new Error(`download: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== CBM_SHA[file]) throw new Error('checksum is wrong: not installed');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cbm-')); fs.writeFileSync(path.join(tmp, file), b);
  const x = run(WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', path.join(tmp, file), '-C', tmp]); if (x.status) throw new Error(`unpack: ${x.stderr}`);
  const from = path.join(tmp, path.basename(CBM)); fs.mkdirSync(path.dirname(CBM), { recursive: true }); fs.copyFileSync(from, CBM); if (!WIN) fs.chmodSync(CBM, 0o755); fs.rmSync(tmp, { recursive: true });
  say(`codebase-memory ${CBM_V} is in ${CBM} (checksum right). Now run: node pc-brain/brain.mjs link`);
}
async function main() {
  if (cmd === 'doctor') return doctor(); if (cmd === 'link') return link(); if (cmd === 'verify') return verify(); if (cmd === 'undo') return undo(); if (cmd === 'backup') return backup(); if (cmd === 'restore') return restore(); if (cmd === 'tools') return tools();
  if (cmd === 'update') { const g = run(which('git'), ['-C', BRAIN, 'pull', '--ff-only']); if (g.status) throw new Error(g.stderr); say(g.stdout.trim()); const l = run(process.execPath, [path.join(BRAIN, 'pc-brain', 'brain.mjs'), 'link'], { timeout: 180000 }); say(l.stdout, l.stderr); process.exitCode = l.status; return; }
  if (cmd === 'ask') { const r = await ask(rest[0], rest.slice(1).join(' '), { cwd: process.cwd() }); say(clean(r.out) || clean(r.err)); process.exitCode = r.code === 0 ? 0 : 1; return; }
  say(read(path.join(BRAIN, 'pc-brain', 'brain.mjs')).split('\n').slice(1, 11).map((l) => l.slice(3)).join('\n'));
}
main().catch((e) => { console.error(`Stopped: ${e.message}`); process.exitCode = 1; });
