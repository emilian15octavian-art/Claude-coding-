#!/usr/bin/env node
// Study shelf: the software engineering study plan from jwasham/coding-interview-university, searchable, nothing loaded until needed.
// Source commit 2399df2f688ba9fafe11c399cc067d7270921bb1 (2026-11-07), by John Washam, licence CC BY-SA 4.0; the index keeps that licence.
//   node scripts/career/study.mjs topics              the plan in order, with the number of links per topic
//   node scripts/career/study.mjs topic <words>       every link of one topic, in study order
//   node scripts/career/study.mjs find <words>        best 8 links from the whole plan
//   node scripts/career/study.mjs build <README.md>   rebuild the index from a scanned copy
//   node scripts/career/study.mjs --self-test
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const INDEX = join(dirname(fileURLToPath(import.meta.url)), '../../.claude/library/study-shelf/index.tsv');
const clean = (s) => s.replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();

function parse(md) { // rows: section, topic, title, link
  const out = [], seen = new Set();
  let section = '', topic = '';
  for (const line of md.split('\n')) {
    const h2 = line.match(/^## (.+)/), h3 = line.match(/^(?:- )?### (.+)/);
    if (h2) { section = topic = clean(h2[1]); continue; }
    if (h3) { topic = clean(h3[1].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')); continue; }
    if (!section || /^(Table of Contents|What is it|LICENSE)/i.test(section)) continue;
    for (const m of line.matchAll(/\[((?:[^[\]]|\[[^\]]*\])+)\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)/g)) {
      const key = `${section}|${topic}|${m[2]}`;
      if (/\.(png|jpe?g|gif|svg)$/i.test(m[2])) continue;
      if (!seen.has(key)) { seen.add(key); out.push([section, topic, clean(m[1]), m[2]]); }
    }
  }
  return out;
}
const load = () => readFileSync(INDEX, 'utf8').trim().split('\n').map((l) => l.split('\t'));
const wordsOf = (a) => a.join(' ').toLowerCase().split(/\s+/).filter(Boolean);
const topicsOf = (rows) => [...rows.reduce((m, r) => m.set(`${r[0]}\t${r[1]}`, (m.get(`${r[0]}\t${r[1]}`) || 0) + 1), new Map())];

function inTopic(rows, words) {
  const exact = rows.filter((r) => r[1].toLowerCase() === words.join(' '));
  return exact.length ? exact : rows.filter((r) => words.every((w) => `${r[0]} ${r[1]}`.toLowerCase().includes(w)));
}
function find(rows, words) {
  const starts = (text, w) => text.split(/[^\p{L}\p{N}+#]+/u).some((x) => x.startsWith(w)); // "git" must not match "digit"
  return rows.map((r) => {
    const [section, topic, title] = r.map((x) => x.toLowerCase());
    const s = words.reduce((n, w) => n + (starts(title, w) ? 3 : 0) + (starts(topic, w) ? 2 : 0) + (starts(section, w) ? 1 : 0), 0);
    return [s + (words.every((w) => starts(`${title} ${topic}`, w)) ? 5 : 0), r];
  }).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, r]) => r);
}
const show = (rows) => console.log(rows.length ? rows.map((r) => `${r[2]} [${r[1]}]\n  ${r[3]}`).join('\n') : 'No match. Try: topics');

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'topics') {
  let last = '';
  for (const [k, n] of topicsOf(load())) {
    const [s, t] = k.split('\t');
    if (s !== last) { console.log(s); last = s; }
    if (t !== s) console.log(`  ${t} (${n})`);
  }
} else if (cmd === 'topic' && rest.length) show(inTopic(load(), wordsOf(rest)));
else if (cmd === 'find' && rest.length) show(find(load(), wordsOf(rest)));
else if (cmd === 'build' && rest[0]) {
  const rows = parse(readFileSync(rest[0], 'utf8'));
  if (rows.length < 400) throw new Error(`only ${rows.length} links, index left alone`);
  writeFileSync(INDEX, rows.map((r) => r.join('\t')).join('\n') + '\n');
  console.log(`${rows.length} links, ${topicsOf(rows).length} topics`);
} else if (cmd === '--self-test') {
  const rows = load(), fails = [];
  const ok = (name, pass) => { if (!pass) fails.push(name); };
  ok('index size', rows.length >= 400);
  ok('four clean columns', rows.every((r) => r.length === 4 && r.every(Boolean) && /^https?:\/\//.test(r[3])));
  ok('topic order', inTopic(rows, ['arrays'])[0]?.[2].includes('Arrays'));
  ok('find', /big.?o/i.test(find(rows, ['big', 'o', 'notation'])[0]?.[2] || ''));
  ok('whole words only', find(rows, ['git']).every((r) => !/digit/i.test(r[2])));
  ok('unknown word gives nothing', find(rows, ['zzqqxx']).length === 0);
  ok('bracketed titles', parse('## A\n- [[Review] B (c)](https://x.y/z_(w))')[0]?.join('|') === 'A|A|[Review] B (c)|https://x.y/z_(w)');
  console.log(fails.length ? `FAIL ${fails.join(', ')}` : 'study shelf 7/7');
  process.exit(fails.length ? 1 : 0);
} else { console.log('Usage: topics | topic <words> | find <words> | build <README.md> | --self-test'); process.exit(1); }
