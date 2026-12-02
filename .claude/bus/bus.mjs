#!/usr/bin/env node
// JSON helper for the cooldown-proof bus (node instead of jq). Paths: BUS_QUEUE, BUS_HEALTH (default next to this file).
//   pick [ID]                 print the id of task ID, or of the first pending task (empty = nothing to do)
//   get ID FIELD              print a task field (arrays joined by spaces)
//   set ID key=value...       set task fields; history=<text> appends a timestamped history line
//   next-title ID             title of the first pending task other than ID ("queue empty" if none)
//   free CLI                  exit 0 if CLI is not cooling (cooldown_until missing or past), 1 if cooling
//   classify FILE EXIT        print ok | ratelimit | fail for a CLI's output + exit code
//   cooldown CLI FILE EXIT    set health[CLI].cooldown_until (reset time parsed from the output, else +60 min for a rate
//                             limit, +BUS_FAIL_COOLDOWN_MIN (15) for another failure); print the ISO time
//   cooling                   print "cli until, ..." for every cooling CLI (empty if none)
//   earliest                  print the earliest cooldown_until among cooling CLIs
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const QUEUE = process.env.BUS_QUEUE || path.join(here, 'queue.json');
const HEALTH = process.env.BUS_HEALTH || path.join(here, 'health.json');
const [cmd, ...args] = process.argv.slice(2);

const load = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const save = (f, j) => { const t = `${f}.tmp-${process.pid}`; fs.writeFileSync(t, `${JSON.stringify(j, null, 2)}\n`); fs.renameSync(t, f); };
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
const RATE = /\b(429|529)\b|rate.?limit|usage limit|cool.?down|try again (at|in|later)|too many requests|overloaded|quota (exceeded|exhausted)|RESOURCE_EXHAUSTED|limit (will )?reset/i;

// Reset time printed by the CLI, if any. Returns ms or null.
export function parseReset(text, now = Date.now()) {
  const isoM = text.match(/(?:at|until|after|resets?)\s+(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?)/i);
  if (isoM && !Number.isNaN(Date.parse(isoM[1]))) return Date.parse(isoM[1]);
  const epoch = text.match(/reset[^0-9]{0,20}(\d{10})\b/i);
  if (epoch) return Number(epoch[1]) * 1000;
  const rel = text.match(/(?:retry[- ]after|try again in|resets? in|wait)\s*:?\s*(\d+(?:\.\d+)?)\s*(s|sec|secs|seconds?|m|min|mins|minutes?|h|hr|hrs|hours?)?\b/i);
  if (rel) { const n = Number(rel[1]); const u = (rel[2] || 's').toLowerCase(); return now + n * 1000 * (u.startsWith('h') ? 3600 : u.startsWith('m') ? 60 : 1); }
  const clock = text.match(/(?:try again at|resets? at|until|available at|reset at)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/i);
  if (clock) {
    let h = Number(clock[1]); const m = Number(clock[2] || 0); const ap = (clock[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
    if (h > 23 || m > 59) return null;
    const utc = /\bUTC\b|\bGMT\b|Z\b/.test(text.slice(clock.index, clock.index + clock[0].length + 6));
    const d = new Date(now);
    if (utc) d.setUTCHours(h, m, 0, 0); else d.setHours(h, m, 0, 0);
    if (d.getTime() <= now) d.setTime(d.getTime() + 86400000);
    return d.getTime();
  }
  return null;
}

const classify = (text, code) => (RATE.test(text) ? 'ratelimit' : Number(code) === 0 ? 'ok' : 'fail');
const coolingList = () => { const h = load(HEALTH, { clis: {} }); const now = Date.now(); return Object.entries(h.clis || {}).filter(([, v]) => v.cooldown_until && Date.parse(v.cooldown_until) > now); };

const q = () => load(QUEUE, { tasks: [] });
const find = (j, id) => (j.tasks || []).find((t) => t.id === id);
switch (cmd) {
  case 'pick': {
    const j = q();
    const t = args[0] ? find(j, args[0]) : (j.tasks || []).find((x) => x.status === 'pending');
    process.stdout.write(t ? t.id : '');
    break;
  }
  case 'get': {
    const v = find(q(), args[0])?.[args[1]];
    process.stdout.write(Array.isArray(v) ? v.join(' ') : v == null ? '' : String(v));
    break;
  }
  case 'set': {
    const j = q(); const t = find(j, args[0]);
    if (!t) { process.stderr.write(`no task ${args[0]}\n`); process.exit(1); }
    for (const kv of args.slice(1)) {
      const i = kv.indexOf('='); const k = kv.slice(0, i); const v = kv.slice(i + 1);
      if (k === 'history') (t.history ||= []).push(`${iso(Date.now())} ${v}`);
      else if (k === 'attempts') t.attempts = (t.attempts || 0) + 1;
      else t[k] = v;
    }
    save(QUEUE, j);
    break;
  }
  case 'next-title': {
    const t = (q().tasks || []).find((x) => x.status === 'pending' && x.id !== args[0]);
    process.stdout.write(t ? `${t.id} ${t.title}` : 'queue empty');
    break;
  }
  case 'free': {
    const v = load(HEALTH, { clis: {} }).clis?.[args[0]];
    process.exit(v?.cooldown_until && Date.parse(v.cooldown_until) > Date.now() ? 1 : 0);
    break;
  }
  case 'classify': {
    let text = ''; try { text = fs.readFileSync(args[0], 'utf8').slice(-20000); } catch { /* empty */ }
    process.stdout.write(classify(text, args[1]));
    break;
  }
  case 'cooldown': {
    let text = ''; try { text = fs.readFileSync(args[1], 'utf8').slice(-20000); } catch { /* empty */ }
    const kind = classify(text, args[2]); const now = Date.now();
    const fallbackMin = kind === 'ratelimit' ? 60 : Number(process.env.BUS_FAIL_COOLDOWN_MIN || 15);
    let until = parseReset(text, now);
    if (!until || until <= now || until > now + 7 * 86400000) until = now + fallbackMin * 60000;
    const h = load(HEALTH, { clis: {} }); h.clis ||= {};
    const sample = (text.split('\n').filter((l) => RATE.test(l))[0] || text.trim().split('\n').pop() || '').slice(0, 160);
    h.clis[args[0]] = { cooldown_until: iso(until), reason: kind, exit: Number(args[2]), seen: iso(now), sample };
    h.updated = iso(now);
    save(HEALTH, h);
    process.stdout.write(iso(until));
    break;
  }
  case 'cooling':
    process.stdout.write(coolingList().map(([k, v]) => `${k} until ${v.cooldown_until}`).join(', '));
    break;
  case 'earliest': {
    const l = coolingList().map(([, v]) => v.cooldown_until).sort();
    process.stdout.write(l[0] || '');
    break;
  }
  default:
    if (cmd) { process.stderr.write(`unknown command ${cmd}\n`); process.exit(2); }
}
