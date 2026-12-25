#!/usr/bin/env node
// Looks up each reference in Crossref. Usage: node cite.mjs refs.txt   (one reference per line)
// Exit: 0 all found, 1 some not found or mismatched, 2 lookup failed (never read as "found").
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const words = (s) => new Set(s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []);

/** Share of the found title's words that are in the reference. */
export function overlap(title, ref) {
  const t = words(title), r = words(ref);
  return t.size ? [...t].filter((w) => r.has(w)).length / t.size : 0;
}

export function judge(ref, items) {
  const year = ref.match(/\b(1[5-9]\d\d|20\d\d)\b/g) ?? [];
  let best = null;
  for (const i of items) {
    const title = i.title?.[0] ?? '';
    const names = (i.author ?? i.editor ?? []).map((p) => p.family).filter(Boolean);
    const got = i.issued?.['date-parts']?.[0]?.[0] ?? null;
    const c = {
      title, year: got, doi: i.DOI, score: overlap(title, ref),
      author: names.length ? names.some((n) => [...words(n)].some((w) => words(ref).has(w))) : null,
      yearOk: !year.length || !got ? null : year.some((y) => Math.abs(+y - got) <= 1),
    };
    // One- or two-word titles match by chance, so they never count on their own.
    c.enough = words(title).size >= 3 || c.author === true;
    const val = c.score + (c.author ? 0.2 : 0) + (c.yearOk ? 0.1 : 0);
    if (!best || val > best.val) best = { ...c, val };
  }
  // Shortened or changed title: same author and year, and at least 4 title words shared.
  if (best && best.score < 0.8 && best.author && best.yearOk && best.score * words(best.title).size >= 3.99) {
    return { ref, status: 'PARTIAL', why: 'title differs, compare', title: best.title, year: best.year, doi: best.doi };
  }
  if (!best || best.score < 0.8 || !best.enough) return { ref, status: 'NOT FOUND' };
  const wrong = [best.author === false && 'author differs', best.yearOk === false && `year is ${best.year}`].filter(Boolean);
  return { ref, status: wrong.length ? 'MISMATCH' : 'FOUND', why: wrong.join(', '), title: best.title, year: best.year, doi: best.doi };
}

export async function check(ref, get = fetch, wait = 3000) {
  try {
    const q = new URLSearchParams({ rows: '5', 'query.bibliographic': ref, select: 'title,author,editor,issued,DOI' });
    const ask = () => get(`https://api.crossref.org/works?${q}`, { signal: AbortSignal.timeout(20000) });
    let r = await ask();
    for (let n = 1; r.status === 429 && n <= 3; n++) { await new Promise((ok) => setTimeout(ok, wait * n)); r = await ask(); }
    if (!r.ok) return { ref, status: 'ERROR', why: `HTTP ${r.status}` };
    return judge(ref, (await r.json()).message.items);
  } catch (e) { return { ref, status: 'ERROR', why: e.cause?.message ?? e.message }; }
}

export const exitCode = (rs) => (rs.some((r) => r.status === 'ERROR') ? 2 : rs.some((r) => r.status !== 'FOUND') ? 1 : 0);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2];
  if (!file || file === '--help') { console.log('Usage: cite.mjs refs.txt (one reference per line)'); process.exit(file ? 0 : 1); }
  // Node's fetch ignores HTTPS_PROXY unless this is set before start (cloud sessions sit behind a proxy).
  if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
    const r = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
    process.exit(r.status ?? 2);
  }
  const refs = readFileSync(file, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean);
  if (!refs.length) { console.error('No references in file'); process.exit(1); }
  const out = [];
  for (const r of refs) out.push(await check(r)); // one at a time: Crossref limits parallel searches
  for (const r of out) console.log(`${r.status}${r.why ? ` (${r.why})` : ''}: ${r.ref}${r.doi ? `\n    ${r.title} (${r.year}) https://doi.org/${r.doi}` : ''}`);
  console.log('\nNOT FOUND is not proof of a fake: books, Romanian works and old texts are often missing from Crossref. Check those in a library catalogue. FOUND does not prove the quote is right.');
  process.exit(exitCode(out));
}
