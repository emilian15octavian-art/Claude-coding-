#!/usr/bin/env node
// Search the opportunity lists DIP gave us (remote jobs, public data, trading research, AI side income, everything "awesome").
//   node scripts/lists/find.mjs <words> [--in jobs|data|trading|desk|money|all-lists] [--max 15]
//   node scripts/lists/find.mjs --self-test
// Text only: nothing from these repos is run. Results are leads written by strangers, not facts: open and check each one.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, utimesSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const LISTS = {
  jobs: 'lukasz-madon/awesome-remote-job',
  data: 'awesomedata/awesome-public-datasets',
  trading: 'paperswithbacktest/awesome-systematic-trading',
  desk: 'blsssdsavip/ai-trading-desk', // by savipww, CC BY 4.0. Some entries trade real money: read only, never connect
  money: 'XiaomingX/ai-money-maker-handbook', // mostly Chinese: search in Chinese too
  'all-lists': 'sindresorhus/awesome',
};
const HOME = join(homedir(), '.cache/bd316-lists');
const WEEK = 7 * 864e5;
const args = process.argv.slice(2);
const opt = (f, d) => { const i = args.indexOf(f); return i < 0 ? d : args.splice(i, 2)[1]; };

function fetchList(id) {
  const dir = join(HOME, id);
  const git = (...a) => spawnSync('git', a, { encoding: 'utf8', timeout: 60000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (!existsSync(join(dir, '.git'))) {
    mkdirSync(HOME, { recursive: true });
    const r = git('clone', '-q', '--depth', '1', `https://github.com/${LISTS[id]}`, dir);
    if (r.status) throw new Error(`${id}: ${r.stderr.trim().slice(0, 200)}`);
  } else if (Date.now() - statSync(dir).mtimeMs > WEEK) {
    git('-C', dir, 'pull', '-q', '--ff-only'); // offline: keep the old copy
    utimesSync(dir, new Date(), new Date());
  }
  return dir;
}
const isText = (n) => /\.(md|rst)$/i.test(n) && !/(code.of.conduct|contributing|pull_request|create-list)/i.test(n);
// Translations of the same list would show every hit several times.
const isCopy = (n) => /readme[._](es|fr|ja|jp|kr|zh)\.md$/i.test(n);
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === '.git' || e.isSymbolicLink() ? []
    : e.isDirectory() ? files(join(dir, e.name)) : isText(e.name) && !isCopy(e.name) ? [join(dir, e.name)] : []));
}
function search(ids, words, max) {
  const want = words.map((w) => w.toLowerCase()), hits = [], seen = new Set();
  for (const id of ids) {
    const dir = fetchList(id);
    for (const f of files(dir)) {
      let head = '';
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        if (/^#{1,6} /.test(line)) { head = line.replace(/^#+ /, '').trim(); continue; }
        const url = line.match(/https?:\/\/[^\s)>\]`"|]+/)?.[0];
        if (!url || seen.has(url)) continue;
        const l = line.toLowerCase(), ctx = `${head} ${f.slice(dir.length)}`.toLowerCase();
        if (!want.every((w) => l.includes(w) || ctx.includes(w)) || !want.some((w) => l.includes(w) || head.toLowerCase().includes(w))) continue;
        seen.add(url);
        const text = line.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>|https?:\/\/\S+|[*|`]/g, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();
        hits.push({ id, head, text: text.slice(0, 160), url, score: want.filter((w) => l.includes(w)).length });
      }
    }
  }
  return { total: hits.length, hits: hits.sort((a, b) => b.score - a.score).slice(0, max) };
}

if (args.includes('--self-test')) {
  const cases = [['jobs', ['remote']], ['data', ['music']], ['trading', ['backtest']], ['desk', ['risk']], ['money', ['ai']], ['all-lists', ['music']]];
  let bad = 0;
  for (const [id, w] of cases) {
    const { total, hits } = search([id], w, 1);
    if (!total || !/^https?:/.test(hits[0].url)) { bad++; console.log(`FAILED ${id}: no result for "${w}"`); } else console.log(`${id}: ${total} results for "${w}"`);
  }
  if (search(['jobs'], ['zzqqxx'], 5).total) { bad++; console.log('FAILED: nonsense word found something'); }
  process.exit(bad ? 1 : 0);
}
const list = opt('--in'), max = Number(opt('--max', 15));
if (!args.length || (list && !LISTS[list])) { console.log(`Use: find.mjs <words> [--in ${Object.keys(LISTS).join('|')}] [--max 15]`); process.exit(2); }
const r = search(list ? [list] : Object.keys(LISTS), args, max);
for (const h of r.hits) console.log(`[${h.id} · ${h.head}] ${h.text}\n   ${h.url}`);
console.log(`${r.hits.length} of ${r.total} results. Leads, not facts: check each page before using it.`);
