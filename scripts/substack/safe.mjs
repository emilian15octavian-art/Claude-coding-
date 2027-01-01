#!/usr/bin/env node
// Locked door in front of the unofficial Substack MCP (@conorbronsdon/substack-mcp, MIT).
// Lets through reading and DRAFTS only. Notes, comments, restacks and everything about single subscribers are refused,
// so nothing goes public from here: DIP presses Publish in Substack.
//   node scripts/substack/safe.mjs                     MCP server (stdio)
//   node scripts/substack/safe.mjs tools               list what is allowed
//   node scripts/substack/safe.mjs call <tool> '{..}'  run one tool from any chat
//   node scripts/substack/safe.mjs --self-test
// Login: never in chat, never in this repo. Cloud: a network secret is added by the proxy, the value here is a dummy.
// PC: `substack-mcp-login` keeps the login on that computer.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const ALLOWED = new Set([
  'create_draft', 'plan_draft_update', 'update_draft', 'update_draft_tags', 'upload_image', // drafts
  'preflight_draft', 'export_draft', 'get_draft', 'list_drafts', 'list_scheduled_posts',
  'get_post', 'list_published_posts', 'search_posts', 'get_post_comments', 'get_post_analytics', 'get_post_tags',
  'get_sections', 'get_publication', 'get_publication_stats', 'get_audience_report', 'get_growth_sources', 'rank_posts',
  'list_publication_tags', 'get_subscriber_count', 'list_public_posts', 'get_public_post', 'get_user_profile',
  'get_profile_feed', 'get_note_thread', 'list_incoming_recommendations', 'list_outgoing_recommendations',
  'list_outgoing_recommendation_stats',
]);

const here = dirname(fileURLToPath(import.meta.url));
const home = process.env.TOOLBELT_HOME || join(homedir(), '.local/share/toolbelt');
const entry = join(home, 'substack/node_modules/@conorbronsdon/substack-mcp/dist/index.js');
const cfgFile = join(here, 'config.json'); // public facts only: {"publication":"https://name.substack.com","userId":"123"}
const cfg = existsSync(cfgFile) ? JSON.parse(readFileSync(cfgFile, 'utf8')) : {};
const cloud = process.env.CLAUDE_CODE_REMOTE === 'true';

function start(fake = false) {
  if (!existsSync(entry)) throw new Error('Not installed: node scripts/toolbelt/check.mjs --install --only substack-mcp');
  const env = { ...process.env, NODE_USE_ENV_PROXY: '1' };
  if (fake || cfg.publication) env.SUBSTACK_PUBLICATION_URL = fake ? 'https://example.substack.com' : cfg.publication;
  if (fake || cfg.userId) env.SUBSTACK_USER_ID = fake ? '1' : String(cfg.userId);
  if (fake || (cloud && !env.SUBSTACK_SESSION_TOKEN)) env.SUBSTACK_SESSION_TOKEN = 'added-by-proxy';
  return spawn(process.execPath, [entry], { env, stdio: ['pipe', 'pipe', 'inherit'] });
}

const refusal = (id, name) => ({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: `Refused: ${name} is switched off here. Only reading and drafts are allowed; DIP publishes in Substack.` }] } });

// Returns {forward} or {reply}. Anything that is not clean single JSON-RPC is refused, never passed on.
export function gate(line) {
  let m;
  try { m = JSON.parse(line); } catch { return {}; }
  if (Array.isArray(m) || !m || typeof m !== 'object') return {};
  if (m.method === 'tools/call' && !ALLOWED.has(m.params?.name)) return { reply: refusal(m.id, String(m.params?.name)) };
  return { forward: JSON.stringify(m) };
}
export function filterReply(line) {
  let m;
  try { m = JSON.parse(line); } catch { return null; }
  if (Array.isArray(m?.result?.tools)) m.result.tools = m.result.tools.filter((t) => ALLOWED.has(t.name));
  return JSON.stringify(m);
}

function serve() {
  const p = start();
  createInterface({ input: process.stdin }).on('line', (l) => {
    const g = gate(l);
    if (g.reply) process.stdout.write(`${JSON.stringify(g.reply)}\n`);
    if (g.forward) p.stdin.write(`${g.forward}\n`);
  }).on('close', () => p.stdin.end());
  createInterface({ input: p.stdout }).on('line', (l) => { const o = filterReply(l); if (o) process.stdout.write(`${o}\n`); });
  p.on('exit', (c) => process.exit(c ?? 0));
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => p.kill(s));
}

// One question, one answer, through the same gate.
function ask(method, params, fake = false) {
  return new Promise((res, rej) => {
    const p = start(fake);
    const t = setTimeout(() => { p.kill(); rej(new Error('no answer in 60 s')); }, 60000);
    const end = (v) => { clearTimeout(t); p.kill(); res(v); };
    const send = (o) => { const g = gate(JSON.stringify({ jsonrpc: '2.0', ...o })); if (g.reply) end(g.reply); else p.stdin.write(`${g.forward}\n`); };
    createInterface({ input: p.stdout }).on('line', (l) => {
      const o = filterReply(l); if (!o) return;
      const m = JSON.parse(o);
      if (m.id === 1) { send({ method: 'notifications/initialized' }); send({ id: 2, method, params }); }
      if (m.id === 2) end(m);
    });
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'bd316', version: '1' } } });
  });
}

const [cmd, name, json] = process.argv.slice(2);
if (cmd === '--self-test') {
  const names = (await ask('tools/list', {}, true)).result.tools.map((t) => t.name);
  const bad = ['create_note', 'create_note_with_link', 'create_post_comment', 'restack', 'add_free_subscriber', 'list_subscribers', 'search_subscribers', 'get_subscriber'];
  const call = (n) => JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: n } });
  const checks = {
    'every allowed tool exists': [...ALLOWED].every((n) => names.includes(n)),
    'nothing else is listed': names.length === ALLOWED.size,
    'public and subscriber tools are refused': bad.every((n) => !names.includes(n) && gate(call(n)).reply && !gate(call(n)).forward),
    'a draft is let through': Boolean(gate(call('create_draft')).forward),
    'a batch cannot smuggle a call': !gate(`[${call('create_note')}]`).forward,
    'a call without a name is refused': !gate('{"jsonrpc":"2.0","id":6,"method":"tools/call"}').forward,
  };
  for (const [k, ok] of Object.entries(checks)) console.log(ok ? '✅' : '❌', k);
  const n = Object.values(checks).filter(Boolean).length;
  console.log(`${n}/${Object.keys(checks).length}`);
  process.exit(n === Object.keys(checks).length ? 0 : 1);
} else if (cmd === 'tools') {
  console.log([...ALLOWED].join('\n'));
} else if (cmd === 'call') {
  if (!cfg.publication || !cfg.userId) { console.error('No Substack address yet: fill scripts/substack/config.json'); process.exit(2); }
  const r = await ask('tools/call', { name, arguments: json ? JSON.parse(json) : {} });
  console.log(r.error ? `Error: ${r.error.message}` : r.result.content.map((c) => c.text ?? `[${c.type}]`).join('\n'));
  process.exit(r.error || r.result.isError ? 1 : 0);
} else serve();
