#!/usr/bin/env node
// Sorts open PhD calls by what can still be done. Usage: node opps.mjs [--as-of YYYY-MM-DD] [--json] [file]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DAY = 864e5;
const parse = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== s) throw new Error(`Bad date: ${s}`);
  return d;
};
const FUNDED = ['salary', 'stipend', 'tuition-free'];
const FUNDING = [...FUNDED, 'fee', 'unknown'];
const MODES = ['remote', 'hybrid', 'onsite'];
const ORDER = ['now', 'plan', 'watch', 'closed', 'reject'];

export function assess(o, asOf) {
  for (const k of ['id', 'name', 'url']) if (!o[k]) throw new Error(`Missing ${k} in ${o.id ?? 'item'}`);
  if (!FUNDING.includes(o.funding)) throw new Error(`Bad funding in ${o.id}: ${o.funding}`);
  if (!MODES.includes(o.mode)) throw new Error(`Bad mode in ${o.id}: ${o.mode}`);
  const today = parse(asOf);
  const daysLeft = o.deadline ? Math.round((+parse(o.deadline) - +today) / DAY) : null;
  const need = o.contactFirst ? 45 : 14; // days a decent application takes
  let status;
  const flags = [];
  if (o.funding === 'fee') { status = 'reject'; flags.push('not funded'); }
  else if (daysLeft === null) status = 'watch';
  else if (daysLeft < 0) status = 'closed';
  else status = daysLeft < need * 2 ? 'now' : 'plan';
  if (daysLeft !== null && daysLeft >= 0 && daysLeft < need) flags.push(`tight: ${daysLeft} days, ${need} advised`);
  if (o.funding === 'unknown') flags.push('funding not checked');
  if (!o.confirmed) flags.push('check official page');
  if (o.mode === 'onsite') flags.push('needs move or home-working deal');
  return { ...o, status, daysLeft, flags };
}

export const rank = (items, asOf) => items.map((o) => assess(o, asOf)).sort((a, b) =>
  ORDER.indexOf(a.status) - ORDER.indexOf(b.status)
  || (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity) || 0
  || MODES.indexOf(a.mode) - MODES.indexOf(b.mode));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = process.argv.slice(2);
  if (a.includes('--help')) { console.log('Usage: opps.mjs [--as-of YYYY-MM-DD] [--json] [file.json]'); process.exit(0); }
  try {
    const i = a.indexOf('--as-of');
    const asOf = i >= 0 ? a.splice(i, 2)[1] : new Date().toISOString().slice(0, 10);
    const file = a.find((x) => !x.startsWith('--')) ?? new URL('../opportunities.json', import.meta.url);
    const rows = rank(JSON.parse(readFileSync(file, 'utf8')).items, asOf);
    if (a.includes('--json')) console.log(JSON.stringify(rows, null, 2));
    else for (const r of rows) console.log(`[${r.status}] ${r.deadline ?? 'no date yet'}${r.daysLeft === null ? '' : ` (${r.daysLeft} days)`} ${r.name}\n    ${r.amount}; ${r.mode}\n    ${[r.watch, ...r.flags].filter(Boolean).join(' | ')}\n    ${r.url}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
