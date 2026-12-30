// Collects the public pages of the built site into items.json for the connector. node tools/connector/build.mjs
import { readFileSync, writeFileSync, globSync } from 'node:fs';
const S = 'https://bleedingdebts316.com', skip = /\/(privacy|cookies|terms|shipping-returns|accessibility|links|newsletter)\//;
const un = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const items = [];
for (const f of [...globSync('dist/en/**/index.html'), ...globSync('dist/comic/ep-*/index.html')].sort()) {
  const path = f.slice(4, -10), h = readFileSync(f, 'utf8');
  if (skip.test(path) || h.includes('http-equiv="refresh"')) continue;
  const name = un(h.match(/<title>(.*?)<\/title>/s)[1]).replace(/ [|·] Bleeding Debts 316$/, '');
  const line = un(h.match(/<meta name="description" content="(.*?)"/s)?.[1] ?? '');
  const text = un((h.match(/<main[^>]*>(.*)<\/main>/s)?.[1] ?? '').replace(/<(script|style|svg|template|noscript|button|form)\b.*?<\/\1>/gs, ' ').replace(/<br[^>]*>|<\/(p|li|h\d|div|section|dd|dt|tr)>/g, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  items.push({ id: path.replace(/^\/(en\/)?|\/$/g, '') || 'home', name, line, link: S + path, text: text.slice(0, 12000) });
}
writeFileSync(new URL('./items.json', import.meta.url), JSON.stringify(items, null, 1) + '\n');
console.log(items.length, 'items');
