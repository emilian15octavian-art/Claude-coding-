#!/usr/bin/env node
// API shelf: every free/public API in public-apis/public-apis (MIT), searchable, nothing loaded until needed.
// Source commit 515d047f2e299b7875508ff39c2d20199df468ae (2026-12-15), scanned 2026-12-31. A new commit needs a new scan and build.
//   node scripts/apis/library.mjs find <words> [--nokey]   best 8 matches (--nokey = works without a key)
//   node scripts/apis/library.mjs try <https link>          one GET, shows status and the first lines
//   node scripts/apis/library.mjs groups                    all groups with counts
//   node scripts/apis/library.mjs build <README.md>         rebuild the index from a scanned copy of the list
//   node scripts/apis/library.mjs --self-test
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const INDEX = join(dirname(fileURLToPath(import.meta.url)), '../../.claude/library/api-shelf/index.tsv');

function parse(md) { // rows: name, group, key, https, link, description
  const out = [];
  let group = '';
  for (const line of md.split('\n')) {
    const h = line.match(/^### (.+?)\s*$/);
    if (h) { group = h[1]; continue; }
    if (!group || group === 'APILayer APIs') continue; // sponsor block
    const m = line.match(/^\|\s*\[(.+?)\]\((https?:\/\/[^\s)]+(?:\([^\s)]*\)[^\s)]*)*)\)\s*\|(.*)$/);
    if (!m) continue;
    const c = m[3].split('|').map((x) => x.replace(/[`\t]/g, ' ').trim());
    const link = new URL(m[2]);
    for (const k of [...link.searchParams.keys()]) if (/^(ref|utm_.*|via|aff.*)$/i.test(k)) link.searchParams.delete(k);
    out.push([m[1].replace(/\t/g, ' '), group, /^no$/i.test(c[1]) ? 'no key' : c[1] || 'unknown', /^yes$/i.test(c[2]) ? 'https' : 'http only', link.href, c[0]]);
  }
  return out;
}
const load = () => readFileSync(INDEX, 'utf8').trim().split('\n').map((l) => l.split('\t'));

function find(rows, words, nokey) {
  return rows.filter((r) => !nokey || r[2] === 'no key').map((r) => {
    const [name, group, , , , desc] = r.map((x) => x.toLowerCase());
    const s = words.reduce((n, w) => n + (name.includes(w) ? 3 : 0) + (group.includes(w) ? 2 : 0) + (desc.includes(w) ? 1 : 0), 0);
    return [s + (words.every((w) => `${name} ${group} ${desc}`.includes(w)) ? 5 : 0), r];
  }).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, r]) => r);
}

const args = process.argv.slice(2), nokey = args.includes('--nokey');
const [cmd, ...rest] = args.filter((a) => a !== '--nokey');
try {
  if (cmd === 'find' && rest.length) {
    const hits = find(load(), rest.join(' ').toLowerCase().split(/\s+/), nokey);
    console.log(hits.length ? hits.map((r) => `${r[0]} [${r[1]} · ${r[2]} · ${r[3]}] ${r[5]}\n  ${r[4]}`).join('\n') : 'No match. Try other words.');
    if (hits.length) console.log('Listed is not tested: read its docs and terms, then use `try`. Sign-ups and paid keys need DIP\'s yes.');
  } else if (cmd === 'try' && /^https:\/\//.test(rest[0] || '')) {
    process.stdout.write(execFileSync('curl', ['-sSL', '--proto', '=https', '--max-time', '20', '--max-filesize', '5000000', '-A', 'api-shelf/1.0', '-w', '\nHTTP %{http_code}\n', '--', rest[0]], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).replace(/^([\s\S]{600})[\s\S]*(\nHTTP \d+\n)$/, '$1…$2'));
  } else if (cmd === 'groups') {
    const n = {};
    for (const r of load()) n[r[1]] = (n[r[1]] || 0) + 1;
    console.log(Object.entries(n).map(([g, c]) => `${g} ${c}`).join(' · '));
  } else if (cmd === 'build' && rest[0]) {
    const rows = parse(readFileSync(rest[0], 'utf8'));
    if (rows.length < 1000) throw new Error(`only ${rows.length} rows, index left alone`);
    writeFileSync(INDEX, rows.map((r) => r.join('\t')).join('\n') + '\n');
    console.log(`${rows.length} APIs written`);
  } else if (cmd === '--self-test') {
    const rows = load();
    if (rows.length < 1000 || rows.some((r) => r.length !== 6 || !/^https?:/.test(r[4]))) throw new Error('index is broken');
    if (!find(rows, ['music'], true).length || find(rows, ['music'], true).some((r) => r[2] !== 'no key')) throw new Error('find is broken');
    if (find(rows, ['zzqqxx'], false).length) throw new Error('find invents matches');
    console.log(`api shelf ok: ${rows.length} APIs, ${rows.filter((r) => r[2] === 'no key').length} without a key`);
  } else { console.error('Usage: library.mjs find <words> [--nokey] | try <https link> | groups | --self-test'); process.exit(1); }
} catch (e) { console.error(/tunnel failed/.test(String(e.stderr || e.message)) ? 'Blocked here: this cloud environment does not allow that host. It works on the PC, or DIP can allow the host.' : e.message); process.exit(1); }
