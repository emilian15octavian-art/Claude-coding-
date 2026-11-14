// Fuzz test (fast-check, open source): thousands of random and hostile inputs against the parts where one bad value
// breaks a whole feature: the Clipper's moment finder, caption timing and ffmpeg arguments, the AI switchboard and
// the Claude desk. Each property states something that must hold for EVERY input; a failure prints the smallest
// input that breaks it.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import fc from 'fast-check';
import { result, root } from './lib.mjs';
import { makeKV, makeDB } from './mock-cf.mjs';

const r = result('fuzz', 'Fuzz: random and hostile inputs never break the Clipper, the AI switchboard or the Claude desk');
await import(pathToFileURL(path.join(root, 'public/tools/clipper/build.js')).href);
const B = globalThis.ClipBuild;
const { makeRouter, PROVIDERS } = await import(pathToFileURL(path.join(root, 'worker/airouter.js')).href);
const { deskAdd, deskReply, deskRemove, deskList } = await import(pathToFileURL(path.join(root, 'worker/desk.js')).href);

let ran = 0;
const prop = async (name, property, runs = 300) => {
  try { await fc.assert(property, { numRuns: runs, seed: 316 }); ran += runs; }
  catch (e) { r.error(`${name}: ${String(e?.message || e).split('\n').slice(0, 6).join(' ').slice(0, 600)}`, 'Reproduce with the counterexample printed here and fix the code (not the test).'); }
};
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const weird = fc.oneof(fc.double({ noNaN: false }), fc.constantFrom(NaN, Infinity, -Infinity, -1, 0, 1e9, undefined, null, '0.5', 'x'));

// ---------- Clipper: moments ----------
await prop('scoreMoments', fc.property(
  fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 0, maxLength: 1200 }),
  fc.constantFrom(3, 10, 15, 20, 30, 45, 60, 90), fc.integer({ min: 1, max: 40 }), fc.boolean(), fc.constantFrom(0.25, 0.5),
  (env, len, want, auto, hop) => {
    const dur = env.length * hop;
    const m = B.scoreMoments(Float32Array.from(env), hop, dur, Math.min(len, dur), want, { auto });
    must(m.length <= want, 'more clips than asked for');
    for (const [i, x] of m.entries()) {
      must(Number.isFinite(x.start) && Number.isFinite(x.len) && Number.isFinite(x.score), `not a number in clip ${i}`);
      must(x.start >= 0 && x.len > 0, `negative start or empty clip ${i}`);
      must(x.start + x.len <= dur + 0.02, `clip ${i} runs past the end of the video (${x.start}+${x.len} > ${dur})`);
      must(x.score >= 0 && x.score <= 1.0001, `score out of range in clip ${i}`);
      must(!i || x.score <= m[i - 1].score + 1e-9, 'clips are not sorted best first');
    }
  }), 400);

// ---------- Clipper: caption timing ----------
const wordsArb = fc.array(fc.record({ text: fc.string({ minLength: 0, maxLength: 14 }), gap: fc.double({ min: 0, max: 3, noNaN: true }), d: fc.double({ min: 0, max: 2, noNaN: true }) }), { maxLength: 260 })
  .map((ws) => { let t = 0; return ws.map((w) => { const start = t + w.gap, end = start + w.d; t = end; return { text: w.text, start, end }; }); });
await prop('phrases + karaokeSteps', fc.property(wordsArb, fc.integer({ min: 1, max: 6 }), fc.integer({ min: 4, max: 40 }), fc.double({ min: 0.5, max: 120, noNaN: true }), (words, maxWords, maxChars, len) => {
  const ph = B.phrases(words, { maxWords, maxChars });
  for (const p of ph) { must(p.words.length >= 1 && p.words.length <= maxWords, 'phrase size out of range'); must(p.words.every((w) => w.text.trim()), 'empty word in a phrase'); }
  const st = B.karaokeSteps(ph, len, 90);
  must(st.length <= 90, 'more caption images than the limit');
  for (const [i, s] of st.entries()) {
    must(s.from >= 0 && s.to <= len + 1e-9 && s.to > s.from, `caption ${i} has a bad time window (${s.from}..${s.to}, clip ${len})`);
    must(ph[s.phrase] && s.active < ph[s.phrase].words.length, 'caption points at a missing word');
    must(!i || s.from >= st[i - 1].from - 1e-9, 'captions are out of order');
  }
}));
await prop('spreadWords', fc.property(fc.array(fc.record({ text: fc.string({ maxLength: 60 }), start: weird, end: weird }), { maxLength: 30 }), (chunks) => {
  for (const w of B.spreadWords(chunks)) must(w.text && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start, `bad word timing ${JSON.stringify(w)}`);
}));

// ---------- Clipper: ffmpeg arguments ----------
await prop('argsFor', fc.property(
  fc.record({ w: fc.constantFrom(720, 1080, 1280, 1920), h: fc.constantFrom(720, 1080, 1280, 1920) }),
  fc.double({ min: 0, max: 7200, noNaN: true }), fc.double({ min: 0.5, max: 120, noNaN: true }), fc.integer({ min: 0, max: 90 }),
  fc.boolean(), fc.boolean(), fc.constantFrom('fill', 'blur', 'nonsense', undefined), weird,
  (P, start, len, n, punch, bar, fit, fx) => {
    const overlays = Array.from({ length: n }, (_, i) => ({ from: i * 0.1, to: i * 0.1 + 0.1, x: '(main_w-overlay_w)/2', y: 'main_h*0.1' }));
    const a = B.argsFor({ start, len, P, overlays, overlayFiles: overlays.map((_, i) => `w${i}.png`), punch, bar, fit, fx, out: 'o.mp4' });
    const flat = a.join(' ');
    must(a.every((x) => typeof x === 'string'), 'a non-text argument');
    must(!/'/.test(flat), 'a single quote in the arguments');
    must(!/NaN|undefined|Infinity|null/.test(flat), `a broken number in the arguments: ${flat.match(/.{0,30}(NaN|undefined|Infinity|null).{0,30}/)?.[0]}`);
    must(a.indexOf('-t') < a.indexOf('in'), 'the cut length is not on the video input');
    must(a[a.length - 1] === 'o.mp4' && a.filter((x) => x === '-i').length === n + 1, 'inputs or output are wrong');
    const g = a[a.indexOf('-filter_complex') + 1];
    must(g.endsWith('[vout]'), 'the picture chain does not end in [vout]');
    // every label is produced exactly once before it is used, and used exactly once
    const made = new Set(['0:v', ...overlays.map((_, i) => `${i + 1}:v`)]);
    for (const part of g.split(';')) {
      const ins = [...part.matchAll(/^((?:\[[^\]]+\])*)/g)][0][1].match(/\[[^\]]+\]/g) ?? [];
      const outs = part.match(/((?:\[[^\]]+\])+)$/)?.[1].match(/\[[^\]]+\]/g) ?? [];
      for (const l of ins) { const k = l.slice(1, -1); must(made.has(k), `label ${l} is used before it exists`); made.delete(k); }
      for (const l of outs) { const k = l.slice(1, -1); must(!made.has(k), `label ${l} is produced twice`); made.add(k); }
    }
    must(made.size === 1 && made.has('vout'), `unused labels left over: ${[...made].join(',')}`);
  }), 400);

// ---------- AI switchboard: any mix of answers, limits and outages ----------
const realFetch = globalThis.fetch;
await prop('AI switchboard', fc.asyncProperty(
  fc.array(fc.record({ cf: fc.constantFrom('ok', 'ok', 'ok', 'rate', 'day', 'down', 'empty'), groq: fc.constantFrom('ok', 'ok', 'rate', 'day', 'down', 'empty', 'garbage'), gemini: fc.constantFrom('ok', 'rate', 'day', 'down'), guard: fc.boolean() }), { minLength: 1, maxLength: 40 }),
  fc.integer({ min: 1, max: 6 }), fc.integer({ min: 1, max: 6 }),
  async (steps, groqBudget, geminiBudget) => {
    let step = steps[0]; const hits = { cf: 0, groq: 0, gemini: 0, guard: 0 }; const dayOut = new Set();
    const fail = (kind) => (kind === 'rate' ? new Response('rate limit', { status: 429 }) : kind === 'day' ? new Response('You exceeded your current quota', { status: 429 }) : new Response('boom', { status: 500 }));
    globalThis.fetch = async (u) => {
      const id = String(u).includes('groq') ? 'groq' : 'gemini'; hits[id]++;
      must(!dayOut.has(id), `${id} was called again after it said its daily allowance is gone`);
      const k = step[id];
      if (k === 'ok') return Response.json({ choices: [{ message: { content: `${id} answer` } }] });
      if (k === 'empty') return Response.json({ choices: [{ message: { content: '  ' } }] });
      if (k === 'garbage') return new Response('<html>not json</html>', { status: 200 });
      if (k === 'day') dayOut.add(id);
      return fail(k);
    };
    const env = { WALL: makeKV(), DB: makeDB(), AI: { run: async (model) => {
      if (/guard/.test(model)) { hits.guard++; return { response: 'safe' }; }
      hits.cf++; must(!dayOut.has('cf'), 'Cloudflare AI was called again after its daily allowance was gone');
      if (step.cf === 'ok') return { response: 'cf answer' };
      if (step.cf === 'empty') return { response: '' };
      if (step.cf === 'day') { dayOut.add('cf'); throw new Error('4006: you have used up your daily free allocation'); }
      throw new Error(step.cf === 'rate' ? '429 too many requests' : 'internal error');
    } } };
    await env.WALL.put('keys', JSON.stringify({ groq: 'k1', gemini: 'k2' }));
    await env.WALL.put('ai-config', JSON.stringify({ budget: { groq: groqBudget, gemini: geminiBudget } }));
    let ai = makeRouter(env);
    for (const [i, s] of steps.entries()) {
      step = s;
      if (i % 5 === 4) { await ai.flush(); ai = makeRouter(env); } // a new request: state must survive
      const before = hits.groq + hits.gemini + hits.cf;
      try {
        const out = await ai.run(s.guard ? '@cf/meta/llama-guard-3-8b' : '@cf/meta/llama-3.1-8b-instruct-fast', { messages: [{ role: 'user', content: 'hi' }] });
        must(typeof out?.response === 'string' && out.response.trim(), 'an empty answer was returned as a success');
        if (s.guard) must(hits.groq + hits.gemini + hits.cf === before, 'the safety model was sent to a chat provider');
      } catch (e) { must(e instanceof Error && e.message.length > 5, 'a failure without a clear message'); must(!s.guard, 'the safety model call failed'); }
    }
    await ai.flush();
    const st = await makeRouter(env).status();
    for (const p of st.providers) {
      must(p.used >= 0 && Number.isFinite(p.percent) && p.percent >= 0 && p.percent <= 100, `bad usage numbers for ${p.id}`);
      if (p.id === 'groq') must(hits.groq <= groqBudget, `Groq was called ${hits.groq} times with a budget of ${groqBudget}`);
      if (p.id === 'gemini') must(hits.gemini <= geminiBudget, `Gemini was called ${hits.gemini} times with a budget of ${geminiBudget}`);
    }
    must(Object.keys(PROVIDERS).every((id) => st.providers.some((p) => p.id === id)), 'a provider is missing from the status');
  }), 150);
globalThis.fetch = realFetch;

// ---------- Claude desk: any sequence of jobs, answers and removals ----------
await prop('Claude desk', fc.asyncProperty(fc.array(fc.oneof(
  fc.record({ op: fc.constant('add'), text: fc.oneof(fc.string({ maxLength: 4000 }), weird), id: fc.option(fc.constantFrom('a', 'b', 'c')) }),
  fc.record({ op: fc.constant('reply'), pick: fc.nat(100), text: fc.oneof(fc.string({ maxLength: 5000 }), weird), status: fc.constantFrom('done', 'open', 'weird', undefined) }),
  fc.record({ op: fc.constant('remove'), pick: fc.nat(100) }),
), { maxLength: 120 }), async (ops) => {
  const env = { WALL: makeKV() };
  for (const o of ops) {
    const jobs = await deskList(env);
    if (o.op === 'add') await deskAdd(env, o.text, 'band', o.id ?? undefined);
    else if (o.op === 'remove') await deskRemove(env, jobs.length ? jobs[o.pick % jobs.length].id : 'missing');
    else if (jobs.length) await deskReply(env, jobs[o.pick % jobs.length].id, o.text, o.status);
    else { let threw = false; try { await deskReply(env, 'missing', 'x'); } catch { threw = true; } must(threw, 'answering a missing job did not fail'); }
  }
  const jobs = await deskList(env);
  must(jobs.length <= 80, 'the desk grew past its limit');
  must(new Set(jobs.map((j) => j.id)).size === jobs.length, 'two jobs share one id');
  for (const j of jobs) { must(typeof j.text === 'string' && j.text.length >= 6 && j.text.length <= 1500, 'a job with bad text was stored'); must(['open', 'done'].includes(j.status), 'a job with an unknown status'); must(!j.reply || j.reply.length <= 3000, 'an answer is too long'); }
}), 200);

r.note(`${ran} random cases run across 6 properties (fixed seed, so a failure repeats).`);
r.finish();
