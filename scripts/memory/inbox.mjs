#!/usr/bin/env node
// Inbox for every chat. A plain script, no AI, prints nothing when there is nothing new (DIP, 30 Dec 2026).
//   hook (UserPromptSubmit, SessionStart): reads the hook JSON on stdin
//     1. DIP's messages that a usage limit cut off, once each
//     2. new lines on the shared shelf (.claude/memory/SHELF.md on main), looked up at most every 30 minutes
//   node scripts/memory/inbox.mjs add "<what>" "<where>" "<what it is good for>" "<which chats or agents>"   adds a shelf line
//   node scripts/memory/inbox.mjs --self-test
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHELF = '.claude/memory/SHELF.md';
const TAIL = 6e6; // transcripts grow past 200 MB: read only the end
const short = (s, n) => { const t = String(s).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const git = (...a) => spawnSync('git', a, { cwd: ROOT, encoding: 'utf8', timeout: 8000 });

const textOf = (d) => {
  const c = d.message?.content;
  if (typeof c === 'string') return c;
  return Array.isArray(c) && !c.some((x) => x.type === 'tool_result') ? c.filter((x) => x.type === 'text').map((x) => x.text).join(' ') : '';
};
const byPerson = (d) => d.type === 'user' && !d.isMeta && !d.isCompactSummary && d.origin?.kind !== 'task-notification' && d.promptSource !== 'system' && !/^\s*<(task-notification|system-reminder|wake)/.test(textOf(d)) && textOf(d).trim() && !textOf(d).startsWith('[Request interrupted');

/** Messages from a person whose turn ended in a usage limit and that no later finished answer covers. */
export function missed(lines) {
  let open = [], cut = false;
  for (const l of lines) {
    if (!l.includes('"type":"user"') && !l.includes('"type":"assistant"')) continue;
    let d; try { d = JSON.parse(l); } catch { continue; }
    if (d.isSidechain) continue;
    if (byPerson(d)) open.push({ id: d.uuid, text: textOf(d) });
    else if (d.type === 'assistant') {
      if (d.isApiErrorMessage && d.error === 'rate_limit') cut = true;
      else if (d.message?.stop_reason === 'end_turn') { open = []; cut = false; }
    }
  }
  return cut ? open : [];
}

const tail = (f) => {
  const fd = fs.openSync(f, 'r'), size = fs.fstatSync(fd).size, n = Math.min(size, TAIL), b = Buffer.alloc(n);
  fs.readSync(fd, b, 0, n, size - n); fs.closeSync(fd);
  const lines = b.toString('utf8').split('\n'); if (n < size) lines.shift();
  return lines;
};
export const items = (md) => md.split('\n').filter((l) => /^- \d{4}-\d\d-\d\d /.test(l));

function hook() {
  let h = {}; try { h = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch { /* run by hand */ }
  const dir = path.join(os.homedir(), '.cache/bd316-inbox'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, `${String(h.session_id || 'hand').replace(/[^\w-]/g, '')}.json`);
  let st = {}; try { st = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* first look */ }
  const out = [];
  if (h.transcript_path && fs.existsSync(h.transcript_path)) {
    const now = short(h.prompt || '', 80);
    const m = missed(tail(h.transcript_path)).filter((x) => !(st.told || []).includes(x.id) && (!now || short(x.text, 80) !== now));
    if (m.length) {
      out.push(`[inbox] A usage limit cut this chat. ${m.length} message(s) from DIP got no finished answer. Read each one in full first, then do them (skill after-cooldown):`);
      m.slice(-8).forEach((x, i) => out.push(`  ${i + 1}. "${short(x.text, 140)}"`));
      st.told = [...(st.told || []), ...m.map((x) => x.id)].slice(-200);
    }
  }
  if (Date.now() - (st.looked || 0) > 18e5) {
    st.looked = Date.now();
    git('fetch', '-q', 'origin', 'main');
    const md = git('show', `origin/main:${SHELF}`).stdout || (fs.existsSync(path.join(ROOT, SHELF)) ? fs.readFileSync(path.join(ROOT, SHELF), 'utf8') : '');
    const all = items(md), fresh = st.seen ? all.filter((l) => !st.seen.includes(l)) : all;
    if (fresh.length) {
      out.push(st.seen ? `[shelf] New from DIP in another chat. Can you use it?` : `[shelf] ${all.length} things DIP gave us, newest first (all: ${SHELF}). Use what fits your task:`);
      fresh.slice(0, st.seen ? 6 : 4).forEach((l) => out.push(`  ${short(l, 210)}`));
    }
    if (md) st.seen = all;
  }
  fs.writeFileSync(f, JSON.stringify(st));
  if (out.length) console.log(out.join('\n'));
}

function add([what, where, good, who = 'all']) {
  if (!what || !where || !good) { console.log('Usage: inbox.mjs add "<what>" "<where>" "<what it is good for>" "<who>"'); process.exit(2); }
  const line = `- ${new Date().toISOString().slice(0, 10)} | ${[what, where, good, who].map((x) => String(x).replace(/[|\n]/g, ' ').trim()).join(' | ')}`;
  if (/\b[\w.+-]+@[\w-]+\.\w+|\b[125678]\d{12}\b|(\+40|\b0)7\d{8}\b|\b(ghp_|sk-|glpat-)/.test(line)) { console.log('Not added: this repo is public and the line holds an address, number or key.'); process.exit(1); }
  const p = path.join(ROOT, SHELF); const s = fs.readFileSync(p, 'utf8');
  if (s.includes(where) && where.startsWith('http')) { console.log('Already on the shelf.'); return; }
  fs.writeFileSync(p, s.replace('<!-- newest first -->', `<!-- newest first -->\n${line}`));
  console.log(`${line}\nNow commit and push it.`);
}

function selfTest() {
  const u = (id, t, x = {}) => JSON.stringify({ type: 'user', uuid: id, origin: { kind: 'human' }, message: { content: t }, ...x });
  const a = (r, x = {}) => JSON.stringify({ type: 'assistant', message: { stop_reason: r, content: [] }, ...x });
  const lim = a('stop_sequence', { isApiErrorMessage: true, error: 'rate_limit' });
  const ids = (l) => missed(l).map((x) => x.id).join();
  const T = [
    ['answered', ids([u('1', 'hi'), a('end_turn')]) === ''],
    ['cut at once', ids([u('1', 'hi'), a('end_turn'), u('2', 'do x'), lim, u('3', 'do y'), lim]) === '2,3'],
    ['cut in the middle', ids([u('1', 'big job'), a('tool_use'), lim]) === '1'],
    ['answered after the limit', ids([u('1', 'x'), lim, u('2', 'go'), a('end_turn')]) === ''],
    ['system notes are not DIP', ids([u('1', '<task-notification>', { origin: { kind: 'task-notification' } }), lim]) === ''],
    ['broken line', ids(['{"type":"user"', u('1', 'x'), lim]) === '1'],
    ['shelf lines', items('# a\n- 2026-12-30 | x | y | z | all\n- no date').length === 1],
  ];
  T.forEach(([n, ok]) => console.log(ok ? '✅' : '❌', n)); process.exit(T.every((x) => x[1]) ? 0 : 1);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === '--self-test') selfTest(); else if (cmd === 'add') add(rest);
else try { hook(); } catch { /* a hook never blocks a chat */ }
