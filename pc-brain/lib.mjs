// Shared helpers for the PC brain. Standard library only.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const WIN = process.platform === 'win32';
export const HOME = os.homedir();
export const BRAIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOCAL = path.join(HOME, '.bd316-brain'); // private to this PC, never in Git
export const read = (f, d = '') => { try { return fs.readFileSync(f, 'utf8'); } catch { return d; } };
export const exists = (f) => fs.existsSync(f);
export function write(f, s) { fs.mkdirSync(path.dirname(f), { recursive: true }); const t = `${f}.tmp${process.pid}`; fs.writeFileSync(t, s); fs.renameSync(t, f); }
export const settings = () => { try { return JSON.parse(read(path.join(LOCAL, 'config.json'), '{}')); } catch { return {}; } };
export const canary = () => (read(path.join(BRAIN, '.claude/memory/CANARY.md')).match(/Token: \*\*([^*]+)\*\*/) || [])[1] || '';

export function which(name) {
  const ext = WIN ? ['.exe', '.cmd', '.bat'] : [''];
  for (const dir of (process.env.PATH || '').split(path.delimiter)) for (const e of ext) {
    const f = path.join(dir, name + e); if (dir && exists(f) && fs.statSync(f).isFile()) return f;
  }
  return '';
}
// npm programs on Windows are .cmd files, which only start through the shell. Only fixed arguments and local
// paths ever come here; text written by a person or an agent always goes in through stdin.
const quote = (a) => (WIN && /[\s&()^]/.test(a) ? `"${a}"` : a);
const viaShell = (bin) => WIN && /\.(cmd|bat)$/i.test(bin);
export function run(bin, args, opt = {}) {
  const sh = viaShell(bin);
  return spawnSync(sh ? quote(bin) : bin, sh ? args.map(quote) : args, { encoding: 'utf8', shell: sh, timeout: 60000, windowsHide: true, ...opt });
}
export function runText(bin, args, input, { cwd = HOME, timeout = 600000, env = {} } = {}) {
  return new Promise((done) => {
    const sh = viaShell(bin); let out = '', err = '', late = false;
    const p = spawn(sh ? quote(bin) : bin, sh ? args.map(quote) : args, { cwd, shell: sh, windowsHide: true, detached: !WIN, env: { ...process.env, ...env } });
    const kill = () => { late = true; if (WIN) spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F']); else try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ } };
    const t = setTimeout(kill, timeout);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(t); done({ code: -1, out, err: String(e) }); });
    p.on('close', (code) => { clearTimeout(t); done({ code: late ? -2 : code, out, err: late ? `stopped after ${timeout / 1000} s` : err }); });
    p.stdin.on('error', () => {}); p.stdin.end(input);
  });
}
export const clean = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').trim();

// Agents that can be asked a question. All start read-only: they can look and think, not change files.
export const ASK = {
  claude: { bin: 'claude', args: ['-p', '--allowedTools', 'Read,Glob,Grep,WebSearch,WebFetch', '--disallowedTools', 'Edit,Write,NotebookEdit,Bash,PowerShell'], note: "the real Claude, on DIP's own plan" },
  opencode: { bin: 'opencode', args: ['run', '--agent', 'brain-ask'], note: 'OpenCode with its default model' },
  kilo: { bin: 'kilo', args: ['run', '--agent', 'brain-ask'], note: 'Kilo with its default model' },
  codex: { bin: 'codex', args: ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '-'], note: 'Codex' },
};
export const LOCAL_APIS = [['ollama', 'http://127.0.0.1:11434/v1', 'Ollama (this PC)'], ['lmstudio', 'http://127.0.0.1:1234/v1', 'LM Studio (this PC)']];
export async function localModels() {
  const out = [];
  await Promise.all(LOCAL_APIS.map(async ([id, url, name]) => {
    try {
      const r = await fetch(`${url}/models`, { signal: AbortSignal.timeout(2500) });
      const models = ((await r.json()).data || []).map((m) => m.id).filter((m) => !/embed/i.test(m));
      if (models.length) out.push({ id, url, name, models });
    } catch { /* not running */ }
  }));
  return out;
}
export async function askLocal(prompt, timeout = 600000) {
  const [api] = await localModels(); if (!api) return { code: -1, out: '', err: 'Ollama or LM Studio is not running, or has no model' };
  const model = settings().localModel && api.models.includes(settings().localModel) ? settings().localModel : api.models[0];
  try {
    const r = await fetch(`${api.url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(timeout),
      body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], stream: false }) });
    const j = await r.json(); return { code: r.ok ? 0 : 1, out: j.choices?.[0]?.message?.content || '', err: r.ok ? '' : JSON.stringify(j).slice(0, 400) };
  } catch (e) { return { code: -1, out: '', err: String(e) }; }
}
export async function ask(agent, prompt, opt = {}) {
  if (agent === 'local') return askLocal(prompt, opt.timeout);
  const a = ASK[agent]; const bin = a && which(a.bin);
  if (!bin) return { code: -1, out: '', err: `${agent} is not installed on this PC` };
  const depth = Number(process.env.BRAIN_DEPTH || 0) + 1;
  return runText(bin, a.args, prompt, { ...opt, env: { BRAIN_DEPTH: String(depth) } });
}
