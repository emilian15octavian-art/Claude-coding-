#!/usr/bin/env node
// Legal deadline calculator. Usage: node deadlines.mjs <rule> <YYYY-MM-DD> [asOf YYYY-MM-DD]
const parse = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') || Number.isNaN(+d) || d.toISOString().slice(0, 10) !== s) throw new Error(`Bad date: ${s}`);
  return d;
};
const days = (d, n) => new Date(+d + n * 864e5);
const months = (d, n) => {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), last));
  return r;
};
export const RULES = {
  'eu-withdrawal': ['contract date', 'Directive 2011/83/EU art. 9 (services, digital content)', (d) => days(d, 14)],
  'eu-withdrawal-not-informed': ['contract date', 'Directive 2011/83/EU art. 10: 14 days + 12 months', (d) => months(days(d, 14), 12)],
  'eu-refund-due': ['date trader got the withdrawal', 'Directive 2011/83/EU art. 13', (d) => days(d, 14)],
  'visa-120': ['start event under the dispute condition', 'Visa scheme rules, 120 days', (d) => days(d, 120)],
  'visa-540-cap': ['transaction processing date', 'Visa scheme rules, 540-day outer cap', (d) => days(d, 540)],
  'psd2-unauthorised': ['debit date', 'Directive (EU) 2015/2366 art. 71: 13 months', (d) => months(d, 13)],
  'csalb': ['date of complaint to the bank', '1 year', (d) => months(d, 12)],
  'lb-dispute': ['date of claim to the firm', 'Bank of Lithuania rules: 1 year', (d) => months(d, 12)],
  'gdpr-access-reply': ['date request received', 'GDPR art. 12(3): 1 month', (d) => months(d, 1)],
};
export function deadline(rule, start, asOf = new Date().toISOString().slice(0, 10)) {
  if (!Object.hasOwn(RULES, rule)) throw new Error(`Unknown rule: ${rule}`);
  const [from, source, fn] = RULES[rule];
  const last = fn(parse(start));
  return { rule, from, start, lastDay: last.toISOString().slice(0, 10), safeDay: days(last, -7).toISOString().slice(0, 10), daysLeft: Math.round((+last - +parse(asOf)) / 864e5), source };
}
if (process.argv[1]?.endsWith('deadlines.mjs')) {
  const [rule, start, asOf] = process.argv.slice(2);
  if (!rule || rule === '--help') {
    console.log('Usage: deadlines.mjs <rule> <start YYYY-MM-DD> [as-of YYYY-MM-DD]\n');
    for (const [k, [from, source]] of Object.entries(RULES)) console.log(`${k.padEnd(28)} from ${from} (${source})`);
  } else {
    try { console.log(JSON.stringify(deadline(rule, start, asOf), null, 2)); } catch (e) { console.error(e.message); process.exit(1); }
  }
}
