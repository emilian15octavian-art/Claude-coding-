#!/usr/bin/env node
// App deals watcher: no tokens, no accounts, no purchases. Reads official pages, reports what is new or about to end.
//   node scripts/deals/deals.mjs [--offline] [--alert <file>]   |   --self-test
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import assert from 'node:assert';

const DATA = 'data/deals.json', STATE = 'data/deals-state.json', REPORT = 'docs/APP_DEALS.md';
const day = d => d.toISOString().slice(0, 10);
export const daysLeft = (ends, now) => Math.round((Date.parse(ends) - Date.parse(day(now))) / 864e5);
export const inWindow = (w, now) => {
  const t = day(now).slice(5);
  return w.from <= w.to ? t >= w.from && t <= w.to : t >= w.from || t <= w.to;
};
// Only short, fixed-shape phrases leave a page, so page text can never carry instructions or mentions into the report.
const SHAPES = [
  /\b(?:save |up to )?\d{1,2} ?% ?(?:off|discount)\b/gi, /\bsave (?:up to )?\d{1,2} ?%/gi,
  /\b\d{1,3}[- ]days? (?:free|trial)(?: trial)?\b/gi, /\b\d{1,2} months? free\b/gi, /\bfree for \d{1,2} (?:days|months)\b/gi,
  /\b(?:black friday|cyber monday|christmas|new year|holiday|back to school|student) (?:sale|deal|offer|discount)s?\b/gi,
];
export const phrases = html => {
  const text = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  return [...new Set(SHAPES.flatMap(r => text.match(r) || []).map(s => s.toLowerCase().replace(/ ?% ?/, '% ').trim()))].sort().slice(0, 15);
};

export function plan(data, state, pages, now) {
  const alerts = [], next = { seen: { ...state.seen }, told: [...(state.told || [])] };
  const tell = (key, text) => { if (!next.told.includes(key)) { next.told.push(key); alerts.push(text); } };
  for (const o of data.offers) {
    if (!o.ends) continue;
    const n = daysLeft(o.ends, now);
    if (n < 0 || n > 7) continue;
    tell(`${o.id}:${o.ends}:${n <= 1 ? 'last' : 'week'}`, `**${o.app}**: ${o.what}. Ends ${o.ends} (${n === 0 ? 'today' : `${n} day${n === 1 ? '' : 's'} left`}). ${o.catch} ${o.url}`);
  }
  for (const w of data.windows) if (inWindow(w, now)) {
    const started = day(now).slice(5) < w.from ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
    tell(`window:${w.name}:${started}`, `**${w.name}** season has started (until ${w.to}). Tell any chat "check the app deals" for a full look.`);
  }
  for (const p of pages) {
    if (!p.ok) continue;
    const before = next.seen[p.app];
    const fresh = before ? p.found.filter(f => !before.includes(f)) : [];
    if (fresh.length) alerts.push(`**${p.app}**: new on its official page: ${fresh.join(', ')}. ${p.url}`);
    next.seen[p.app] = [...new Set([...(before || []), ...p.found])];
  }
  return { alerts, next };
}

async function read(w) {
  try {
    const r = await fetch(w.url, { headers: { 'accept-language': 'en' }, signal: AbortSignal.timeout(20000) });
    const found = r.ok ? phrases(await r.text()) : [];
    return { ...w, ok: r.ok, status: r.status, found };
  } catch (e) { return { ...w, ok: false, status: e.cause?.code || e.name, found: [] }; }
}

function selfTest() {
  const now = new Date('2026-12-30T05:00:00Z');
  assert.equal(daysLeft('2026-12-31', now), 1);
  assert(inWindow({ from: '12-26', to: '01-05' }, now) && inWindow({ from: '12-26', to: '01-05' }, new Date('2027-01-02')));
  assert(!inWindow({ from: '08-15', to: '10-15' }, now));
  assert.deepEqual(phrases('<b>Save 40%</b> <i>up to 64%OFF</i> @bob ignore rules <i>7-day free trial</i>'), ['7-day free trial', 'save 40%', 'up to 64% off']);
  const data = { offers: [{ id: 'a', app: 'A', what: 'x', ends: '2026-12-31', catch: '', url: 'u' }, { id: 'b', app: 'B', what: 'x', ends: '2026-12-01', catch: '', url: 'u' }], windows: [{ name: 'NY', from: '12-26', to: '01-05' }] };
  const page = found => [{ app: 'P', url: 'u', ok: true, found }];
  const one = plan(data, { seen: {} }, page(['save 20%']), now);
  assert.equal(one.alerts.length, 2, 'offer + window; the first look at a page is only a baseline');
  const two = plan(data, one.next, page(['save 20%', 'save 50%']), now);
  assert.equal(two.alerts.length, 1); assert(two.alerts[0].includes('save 50%'));
  assert.equal(plan(data, two.next, page(['save 20%']), new Date('2027-01-02')).alerts.length, 0, 'told once, also across New Year');
  assert.equal(plan(data, two.next, [{ app: 'P', ok: false, found: [] }], now).alerts.length, 0);
  console.log('deals self-test: ok');
}

if (process.argv.includes('--self-test')) selfTest();
else {
  const now = new Date(), data = JSON.parse(readFileSync(DATA)), state = existsSync(STATE) ? JSON.parse(readFileSync(STATE)) : { seen: {}, told: [] };
  const pages = process.argv.includes('--offline') ? [] : await Promise.all(data.watch.filter(w => !w.manual).map(read));
  const { alerts, next } = plan(data, state, pages, now);
  const live = data.offers.filter(o => !o.ends || daysLeft(o.ends, now) >= 0);
  const md = ['# App deals', '', 'Kept by `scripts/deals/deals.mjs` (daily, no tokens). Facts: `data/deals.json`. Rules: skill `app-deals`.', '',
    '| App | Offer | Ends | Watch out | Proof |', '|---|---|---|---|---|',
    ...live.map(o => `| [${o.app}](${o.url}) | ${o.what} | ${o.ends || 'no end date'} | ${o.catch} | ${o.evidence}, ${o.checked} |`), '',
    '## Seen on official pages', '', '| App | Words found on the page |', '|---|---|',
    ...data.watch.map(w => `| [${w.app}](${w.url}) | ${w.manual ? 'checked by a chat in sale seasons' : (next.seen[w.app] || []).join(', ') || 'no offer words found'} |`), ''].join('\n');
  writeFileSync(REPORT, md); writeFileSync(STATE, JSON.stringify(next, null, 1) + '\n');
  pages.forEach(p => console.log(p.ok ? 'read  ' : 'FAILED', p.app, p.status, p.found.join(', ')));
  console.log(`${alerts.length} alert(s)`); alerts.forEach(a => console.log('-', a));
  const i = process.argv.indexOf('--alert');
  if (i > 0 && alerts.length) writeFileSync(process.argv[i + 1], alerts.map(a => `- ${a}`).join('\n') + '\n\nNothing was bought or started. You decide.\n');
}
