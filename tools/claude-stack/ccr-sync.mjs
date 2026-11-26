#!/usr/bin/env node
// Builds the claude-code-router (CCR v3) gateway config from the API keys in your environment, so keys never live in
// a file you edit and the fallback chain only lists providers you can actually use.
//   primary : Anthropic (ANTHROPIC_API_KEY)  - or a Claude subscription imported once in `ccr ui` (Providers → Claude Code)
//   backups : OpenRouter free models (OPENROUTER_API_KEY) → Gemini free tier (GEMINI_API_KEY / GOOGLE_API_KEY)
//             → local Ollama (if it answers on 127.0.0.1:11434) → DeepSeek (DEEPSEEK_API_KEY, PAID: only with
//             CCR_ALLOW_PAID=1)
// Fallback mode "model-chain": every request tries the primary first; on 429 / 5xx / network errors CCR waits
// (honours Retry-After, else 1-30 s backoff) and moves down the chain. The next request starts at the primary again,
// so it switches back by itself once the cooldown is over.
// Cheap work (Claude Code's haiku-class background calls, Agent/Task subagents) goes to the fast/cheap model.
// CCR must be stopped while this runs (claude-auto does that). Prints no secrets.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const env = process.env;
const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
const require = createRequire(path.join(root, '@musistudio/claude-code-router', 'package.json'));
const Database = require('better-sqlite3');
const dbPath = path.join(os.homedir(), '.claude-code-router', 'config.sqlite');
const db = new Database(dbPath);

const ollamaUp = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(1500) }).then((r) => r.ok).catch(() => false);
const P = [];
const add = (name, ok, def) => { if (ok) P.push({ name, enabled: true, ...def }); };
add('anthropic', !!env.ANTHROPIC_API_KEY, { type: 'anthropic_messages', api_base_url: 'https://api.anthropic.com/v1/messages', api_key: env.ANTHROPIC_API_KEY,
  models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
  modelDescriptions: { 'claude-haiku-5-5': 'Fast low-cost model: code search, file triage, summaries, small edits, parallel subagents.' } });
add('openrouter', !!env.OPENROUTER_API_KEY, { type: 'openai_chat_completions', api_base_url: 'https://openrouter.ai/api/v1/chat/completions', api_key: env.OPENROUTER_API_KEY,
  models: ['qwen/qwen3-coder:free', 'deepseek/deepseek-chat-v3.1:free'],
  modelDescriptions: { 'qwen/qwen3-coder:free': 'Free coding model (backup): code search, summaries, small edits.' } });
const gkey = env.GEMINI_API_KEY || env.GOOGLE_API_KEY;
add('gemini', !!gkey, { type: 'openai_chat_completions', api_base_url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', api_key: gkey,
  models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  modelDescriptions: { 'gemini-2.5-flash': 'Fast, long context (free tier): reading large logs and documents, summaries.' } });
add('ollama', ollamaUp, { type: 'openai_chat_completions', api_base_url: 'http://127.0.0.1:11434/v1/chat/completions', api_key: 'ollama', models: [env.CCR_OLLAMA_MODEL || 'qwen2.5-coder:7b'] });
add('deepseek', !!env.DEEPSEEK_API_KEY && env.CCR_ALLOW_PAID === '1', { type: 'openai_chat_completions', api_base_url: 'https://api.deepseek.com/chat/completions', api_key: env.DEEPSEEK_API_KEY, models: ['deepseek-chat'] });

const has = (n) => P.some((p) => p.name === n);
const primary = has('anthropic') ? 'anthropic/claude-sonnet-5-5' : null; // else: the imported Claude Code (subscription) provider set in `ccr ui`
const chain = [has('anthropic') && 'anthropic/claude-haiku-5-5', has('openrouter') && 'openrouter/qwen/qwen3-coder:free', has('gemini') && 'gemini/gemini-2.5-flash', has('ollama') && `ollama/${env.CCR_OLLAMA_MODEL || 'qwen2.5-coder:7b'}`, has('deepseek') && 'deepseek/deepseek-chat'].filter(Boolean);
const cheap = has('anthropic') ? 'anthropic/claude-haiku-5-5' : chain[0];

const row = db.prepare("select key, value_json from app_config").all();
if (row.length !== 1) throw new Error(`unexpected CCR config layout (${row.length} rows): open "ccr ui" once, then re-run`);
const cfg = JSON.parse(row[0].value_json);
const keep = (cfg.Providers ?? []).filter((p) => !['anthropic', 'openrouter', 'gemini', 'ollama', 'deepseek'].includes(p.name)); // imported providers (e.g. Claude Code subscription) stay
cfg.Providers = [...keep, ...P];
cfg.HOST = '127.0.0.1'; cfg.gateway = { ...(cfg.gateway ?? {}), host: '127.0.0.1', port: 3456, enabled: true };
cfg.Router = {
  ...(cfg.Router ?? {}),
  builtInRules: { 'claude-code': { enabled: true }, codex: { enabled: true } },
  fallback: chain.length ? { mode: 'model-chain', models: chain, retryCount: 2 } : { mode: 'retry', models: [], retryCount: 2 },
  rules: [
    ...(cfg.Router?.rules ?? []).filter((r) => !String(r.id).startsWith('auto-')),
    ...(cheap ? [{ id: 'auto-background', name: 'Background / haiku-class calls → cheap model', type: 'condition', enabled: true,
      condition: { left: 'request.body.model', operator: 'contains', right: 'haiku' }, rewrites: [{ operation: 'set', key: 'request.body.model', value: cheap }] }] : []),
  ],
};
db.prepare('update app_config set value_json = ?, updated_at = ? where key = ?').run(JSON.stringify(cfg), new Date().toISOString(), row[0].key);

const report = { providers: cfg.Providers.map((p) => p.name), primary: primary ?? '(imported Claude Code provider, or the first backup)', fallbackChain: chain, cheapModel: cheap ?? '-', ollama: ollamaUp };
console.log(JSON.stringify(report, null, 1));
if (!primary && !keep.length) console.log('No primary yet: set ANTHROPIC_API_KEY, or run `ccr ui` → Providers → Add → Claude Code (uses your Claude login).');
