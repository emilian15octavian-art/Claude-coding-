// Builds www/data/words.txt from the CMU Pronouncing Dictionary (BSD-style licence, see THIRD_PARTY_NOTICES).
// Each line: <code>\t<words separated by spaces>. Code = syllable count (1-9) + the stressed vowel:
//   a AA (father)  e AE (cat)  u AH (but)  o AO (thought)  w AW (now)  y AY (night)  h EH (bed)  r ER (bird)
//   j EY (day)  i IH (sit)  E IY (see)  O OW (go)  Y OY (boy)  k UH (book)  U UW (you)
// Usage: node scripts/build-dict.mjs path/to/cmudict.dict
// Source: https://github.com/cmusphinx/cmudict
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const V = { AA: 'a', AE: 'e', AH: 'u', AO: 'o', AW: 'w', AY: 'y', EH: 'h', ER: 'r', EY: 'j', IH: 'i', IY: 'E', OW: 'O', OY: 'Y', UH: 'k', UW: 'U' };
const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/build-dict.mjs path/to/cmudict.dict');
const groups = new Map(); let n = 0;
for (const raw of readFileSync(src, 'utf8').split('\n')) {
  const line = raw.split('#')[0].trim(); if (!line) continue;
  const [w, ...ph] = line.split(/\s+/);
  if (w.includes('(') || w.length > 13 || !/^[a-z]+('(s|t|m|re|ve|ll|d))?$/.test(w)) continue;
  const vs = ph.filter((p) => /\d$/.test(p)); if (!vs.length) continue;
  const st = vs.find((p) => p.endsWith('1')) || vs.find((p) => p.endsWith('2')) || vs[0];
  const code = String(Math.min(vs.length, 9)) + V[st.slice(0, -1)];
  if (!groups.has(code)) groups.set(code, []); groups.get(code).push(w); n++;
}
const out = [...groups.entries()].sort().map(([c, ws]) => c + '\t' + ws.sort().join(' ')).join('\n');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
writeFileSync(join(root, 'www', 'data', 'words.txt'), out);
console.log('www/data/words.txt', n, 'words,', (out.length / 1024).toFixed(0) + ' KB');
