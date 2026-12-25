#!/usr/bin/env node
// Finds live, open-licence GitHub repos for a task. Read-only: installs nothing.
//   node scripts/skills/git-hunt.mjs <words>       free search, best 8
//   node scripts/skills/git-hunt.mjs --topic tokens|api|jobs|study|video|music|seo|security
import { execFileSync } from 'node:child_process';

const TOPICS = {
  tokens: ['claude code token usage', 'llm context compression agent', 'agent token saver'],
  api: ['reverse engineer api', 'har openapi', 'mitmproxy openapi'],
  jobs: ['ai job search agent', 'job application tracker cv', 'job scraper europe'],
  study: ['phd search agent', 'phd application', 'scholarship agent', 'scholarships europe'],
  video: ['short video automation', 'lyric video generator', 'ffmpeg video agent'],
  music: ['music promotion automation', 'music marketing agent', 'beat detection video'],
  seo: ['seo agent skill', 'ai search visibility'],
  security: ['prompt injection scanner', 'agent skill security scanner'],
};
const OPEN = /^(MIT|Apache-2\.0|BSD-[23]-Clause|ISC|MPL-2\.0|CC0-1\.0|Unlicense|0BSD)$/;
const args = process.argv.slice(2);
const queries = args[0] === '--topic' ? TOPICS[args[1]] : args.length ? [args.join(' ')] : null;
if (!queries) { console.error(`Usage: git-hunt.mjs <words> | --topic ${Object.keys(TOPICS).join('|')}`); process.exit(1); }

const since = new Date(Date.now() - 180 * 864e5).toISOString().slice(0, 10);
const seen = new Map();
let failed = 0;
for (const q of queries) {
  try {
    const out = execFileSync('gh', ['api', '-X', 'GET', 'search/repositories', '-f', `q=${q} pushed:>${since} archived:false stars:>=5`, '-f', 'per_page=20'], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2e7 });
    for (const r of JSON.parse(out).items) seen.set(r.full_name, r);
  } catch (e) { failed++; console.error(`Search failed for "${q}": ${String(e.stderr || e.message).trim().split('\n')[0]}`); }
}
if (failed === queries.length) process.exit(2);
const all = [...seen.values()];
const ok = all.filter((r) => OPEN.test(r.license?.spdx_id ?? '')).sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 8);
for (const r of ok) console.log(`${r.full_name} | ${r.stargazers_count} stars | ${r.license.spdx_id} | pushed ${r.pushed_at.slice(0, 10)} | since ${r.created_at.slice(0, 7)} | ${(r.description || '').slice(0, 110)}`);
console.log(`${ok.length} shown of ${all.length} found (rest: licence unclear/restrictive or fewer stars). Stars are not proof: vet before use.`);
