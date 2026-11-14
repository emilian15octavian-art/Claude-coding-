// 🧠 AI switchboard: every AI call of the site and the hive goes through here.
// It keeps count of what each AI provider has used today and moves to the next provider BEFORE a limit is hit
// (at 80% of the daily allowance), and at once when a provider answers "limit reached" or is down.
//
// How it plugs in: withAI(env) returns env with env.AI replaced by the switchboard. It has the same
// run(model, { messages, max_tokens, temperature }) -> { response } shape as Cloudflare Workers AI, so no bot changes.
//
// Providers are used in ORDER. Cloudflare Workers AI needs no key. The others join when a key is saved in the
// admin 🔑 box (or as a Cloudflare secret of the name in `env`). Keys are never returned to the browser.
// Daily allowances and model names can be changed without a deploy: KV "ai-config" =
//   { order: ['cf', 'groq', ...], budget: { gemini: 500 }, model: { gemini: 'gemini-3.8-flash' }, threshold: 0.8 }

const CHAT = (url) => async ({ key, model, messages, max_tokens, temperature }) => {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages, max_tokens, temperature }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) { const t = (await r.text().catch(() => '')).slice(0, 300); const e = new Error(`${r.status} ${t}`); e.status = r.status; throw e; }
  const d = await r.json();
  return String(d?.choices?.[0]?.message?.content ?? '');
};

// unit: what the daily budget counts. 'neurons' is Cloudflare's own measure (estimated from the text length); 'calls' is requests.
export const PROVIDERS = {
  cf:         { name: 'Cloudflare Workers AI', unit: 'neurons', budget: 10000 },
  groq:       { name: 'Groq',       env: 'GROQ_API_KEY',       unit: 'calls', budget: 1000,  model: 'llama-3.1-8b-instant',                  call: CHAT('https://api.groq.com/openai/v1/chat/completions') },
  gemini:     { name: 'Gemini',     env: 'GEMINI_API_KEY',     unit: 'calls', budget: 200,   model: 'gemini-3.8-flash',                      call: CHAT('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions') },
  openrouter: { name: 'OpenRouter', env: 'OPENROUTER_API_KEY', unit: 'calls', budget: 50,    model: 'meta-llama/llama-3.3-70b-instruct:free', call: CHAT('https://openrouter.ai/api/v1/chat/completions') },
  deepseek:   { name: 'DeepSeek',   env: 'DEEPSEEK_API_KEY',   unit: 'calls', budget: 300,   model: 'deepseek-chat',                         call: CHAT('https://api.deepseek.com/chat/completions') },
  grok:       { name: 'Grok',       env: 'XAI_API_KEY',        unit: 'calls', budget: 300,   model: 'grok-3-mini',                           call: CHAT('https://api.x.ai/v1/chat/completions') },
};
export const AI_ORDER = ['cf', 'groq', 'gemini', 'openrouter', 'deepseek', 'grok']; // free allowances first, paid last
export const AI_KEY_SLOTS = Object.fromEntries(Object.entries(PROVIDERS).filter(([, p]) => p.env).map(([id, p]) => [id, p.env]));

const today = () => new Date().toISOString().slice(0, 10);
const nextMidnight = () => Date.parse(`${today()}T00:00:00Z`) + 864e5;
const tokens = (messages, out = '') => [Math.ceil((messages || []).reduce((n, m) => n + String(m.content || '').length, 0) / 4), Math.ceil(String(out).length / 4)];
// Cloudflare's price for the small Llama model: about 4.1 neurons per 1000 words in, 34.9 per 1000 words out.
const neurons = (messages, out) => { const [i, o] = tokens(messages, out); return i * 0.004119 + o * 0.034868 + 0.5; };

// What kind of failure was it? 'day' = today's allowance is gone; 'rate' = too fast, wait a little; 'down' = anything else.
export const classify = (e) => {
  const s = `${e?.status || ''} ${e?.message || e}`.toLowerCase();
  if (/4006|daily|per day|free allocation|insufficient.?(balance|credit|quota)|quota exceeded|exceeded your current quota|402/.test(s)) return 'day';
  if (/429|rate.?limit|too many|capacity|3040|overloaded|resource_exhausted/.test(s)) return 'rate';
  return 'down';
};

export function makeRouter(env) {
  const native = env.AI && !env.AI.__router ? env.AI : null;
  let state = null, cfg = null, keys = null, dirty = new Set(), coolDirty = false;

  const load = async () => {
    if (state) return;
    const [c, cool, saved] = env.WALL
      ? await Promise.all([env.WALL.get('ai-config', 'json').catch(() => null), env.WALL.get('ai-cool', 'json').catch(() => null), env.WALL.get('keys', 'json').catch(() => null)])
      : [null, null, null];
    cfg = c ?? {}; keys = saved ?? {};
    state = { day: today(), used: {}, cool: cool ?? {} };
    if (env.DB) {
      try {
        await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (day TEXT NOT NULL, provider TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, units REAL NOT NULL DEFAULT 0, fails INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, provider))').run();
        const { results } = await env.DB.prepare('SELECT provider, calls, units, fails FROM ai_usage WHERE day = ?').bind(state.day).all();
        for (const r of results ?? []) state.used[r.provider] = { calls: r.calls, units: r.units, fails: r.fails, add: { calls: 0, units: 0, fails: 0 } };
      } catch { /* count in memory only */ }
    }
  };
  const u = (id) => (state.used[id] ??= { calls: 0, units: 0, fails: 0, add: { calls: 0, units: 0, fails: 0 } });
  const keyOf = (id) => (id === 'cf' ? (native ? 'native' : '') : keys[id] || env[PROVIDERS[id].env] || '');
  const budget = (id) => Number(cfg.budget?.[id]) || PROVIDERS[id].budget;
  const ratio = (id) => u(id).units / budget(id);
  const cooling = (id) => (state.cool[id] || 0) > Date.now();
  const order = () => (Array.isArray(cfg.order) && cfg.order.length ? cfg.order : AI_ORDER).filter((id) => PROVIDERS[id] && keyOf(id));

  // Who to try, in order: providers under the threshold first, then the ones between the threshold and 100%
  // (better than no answer at all). Providers on a cooldown or over 100% are left out.
  const plan = () => {
    const th = Number(cfg.threshold) > 0 && Number(cfg.threshold) <= 1 ? Number(cfg.threshold) : 0.8;
    const ok = order().filter((id) => !cooling(id) && ratio(id) < 1);
    return [...ok.filter((id) => ratio(id) < th), ...ok.filter((id) => ratio(id) >= th).sort((a, b) => ratio(a) - ratio(b))];
  };
  const record = (id, units, failed) => { const x = u(id); x.calls++; x.add.calls++; x.units += units; x.add.units += units; if (failed) { x.fails++; x.add.fails++; } dirty.add(id); };
  const cool = (id, until) => { state.cool[id] = until; coolDirty = true; };

  const run = async (model, opts = {}) => {
    // Safety classifiers (Llama Guard) exist only on Cloudflare: never send them elsewhere, a chat model would answer wrongly.
    if (/guard/i.test(String(model))) { if (!native) throw new Error('No AI'); return native.run(model, opts); }
    await load();
    const tried = [];
    for (const id of plan()) {
      const p = PROVIDERS[id];
      try {
        let text, raw;
        if (id === 'cf') { raw = await native.run(model, opts); text = String(raw?.response ?? ''); }
        else text = await p.call({ key: keyOf(id), model: cfg.model?.[id] || p.model, messages: opts.messages ?? [], max_tokens: opts.max_tokens ?? 256, temperature: opts.temperature ?? 0.7 });
        if (!text.trim()) throw new Error('empty answer');
        record(id, p.unit === 'neurons' ? neurons(opts.messages, text) : 1, false);
        if (id === 'cf') { try { raw.provider = 'cf'; } catch {} return raw; }
        return { response: text, provider: id };
      } catch (e) {
        const kind = classify(e);
        // a failed request still used one request of a per-call allowance; Cloudflare bills nothing for an outage
        record(id, p.unit === 'calls' ? 1 : (kind === 'down' ? 0 : neurons(opts.messages, '')), true);
        // 'day': out until tomorrow (UTC). 'rate': 15 minutes. 'down': 5 minutes after 3 failures today.
        if (kind === 'day') cool(id, nextMidnight()); else if (kind === 'rate') cool(id, Date.now() + 15 * 6e4); else if (u(id).fails >= 3) cool(id, Date.now() + 5 * 6e4);
        tried.push(`${p.name}: ${kind} (${String(e?.message || e).slice(0, 80)})`);
      }
    }
    throw new Error(tried.length ? `Every AI provider failed — ${tried.join(' | ')}` : 'No AI provider is available right now (all at their daily limit or cooling down)');
  };

  // Save the counters once per request / shift (D1 for the counts, one KV write only when a cooldown changed).
  const flush = async () => {
    if (!state) return;
    const ids = [...dirty]; dirty = new Set();
    if (env.DB && ids.length) {
      try {
        await env.DB.batch(ids.map((id) => { const a = u(id).add; const st = env.DB.prepare('INSERT INTO ai_usage (day, provider, calls, units, fails) VALUES (?, ?, ?, ?, ?) ON CONFLICT(day, provider) DO UPDATE SET calls = calls + excluded.calls, units = units + excluded.units, fails = fails + excluded.fails').bind(state.day, id, a.calls, a.units, a.fails); u(id).add = { calls: 0, units: 0, fails: 0 }; return st; }));
      } catch { /* keep going */ }
    }
    if (coolDirty && env.WALL) { coolDirty = false; const live = Object.fromEntries(Object.entries(state.cool).filter(([, t]) => t > Date.now())); try { await env.WALL.put('ai-cool', JSON.stringify(live)); } catch {} }
  };

  // For the admin page: who is connected, how much of today's allowance is used, who is active.
  const status = async () => {
    await load();
    const next = plan()[0] || null;
    return {
      day: state.day, active: next, threshold: Number(cfg.threshold) || 0.8,
      providers: (Array.isArray(cfg.order) && cfg.order.length ? cfg.order : AI_ORDER).filter((id) => PROVIDERS[id]).map((id) => ({
        id, name: PROVIDERS[id].name, connected: !!keyOf(id), unit: PROVIDERS[id].unit, used: Math.round(u(id).units), budget: budget(id),
        percent: Math.min(100, Math.round(ratio(id) * 100)), calls: u(id).calls, fails: u(id).fails,
        resting: cooling(id) ? new Date(state.cool[id]).toISOString() : null,
      })),
    };
  };

  return { __router: true, run, flush, status };
}

// env with the switchboard as env.AI. If there is no AI at all (no Cloudflare binding and no key) env.AI stays unset,
// so the existing "No AI: skipped" paths keep working.
export const withAI = (env) => {
  if (env.AI?.__router) return env;
  const hasKeyHint = !!env.AI || Object.values(AI_KEY_SLOTS).some((k) => env[k]) || !!env.WALL;
  if (!hasKeyHint) return env;
  return { ...env, AI: makeRouter(env) };
};

// 🔑 Test a pasted provider key with one tiny question before it is saved.
export const testAIKey = async (id, key, model) => {
  const p = PROVIDERS[id]; if (!p?.call) throw new Error('Unknown AI provider');
  const text = await p.call({ key, model: model || p.model, messages: [{ role: 'user', content: 'Reply with the single word: ok' }], max_tokens: 8, temperature: 0 });
  if (!text.trim()) throw new Error('The provider answered with nothing');
  return `✅ ${p.name} answers (model ${model || p.model}). The hive will switch to it when the providers before it get close to their daily limit.`;
};
