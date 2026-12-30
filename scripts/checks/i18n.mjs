// Check 3: translations. Every key exists in all 8 files, no empty strings, no leftover English.
// Also lists content (bios, legal pages, roles, alt texts…) that falls back to English.
import fs from 'node:fs';
import path from 'node:path';
import { langs, root, result, walk } from './lib.mjs';

const r = result('i18n', 'Translations: complete in all 8 languages');
const dir = path.join(root, 'src/content/i18n');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (k === '_meta' ? [] : v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const files = Object.fromEntries(langs.map((l) => [l, Object.fromEntries(flat(JSON.parse(fs.readFileSync(path.join(dir, `${l}.json`), 'utf8'))))]));

// Text that is correctly the same as English (names, brands, international words).
const allowed = new Set(JSON.parse(fs.readFileSync(path.join(dir, '_allowed-identical.json'), 'utf8')).values);
const en = files.en;
for (const l of langs.slice(1)) {
  const cur = files[l];
  const meta = JSON.parse(fs.readFileSync(path.join(dir, `${l}.json`), 'utf8'))._meta ?? {};
  if (meta.status === 'needs native review') r.note(`${l}.json is a draft: needs review by a native speaker.`);
  for (const k of Object.keys(en)) {
    if (!(k in cur)) r.error(`${l}.json: missing key "${k}" (English: "${en[k]}")`, `Add "${k}" to src/content/i18n/${l}.json. Until then visitors see the English text.`);
    else if (typeof cur[k] !== 'string' || !cur[k].trim()) r.error(`${l}.json: "${k}" is empty`, `Write the ${l} translation for "${en[k]}".`);
    else if (cur[k] === en[k] && !allowed.has(en[k])) r.error(`${l}.json: "${k}" is still in English ("${en[k]}")`, `Translate it, or if it really is the same in ${l} (a name or an international word), add the text to src/content/i18n/_allowed-identical.json.`);
    else {
      const need = [...en[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      const have = [...cur[k].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
      if (need !== have) r.error(`${l}.json: "${k}" must contain the placeholders {${need}} (found {${have}})`, 'Keep words in {curly brackets} exactly as in English; they are replaced automatically.');
    }
  }
  for (const k of Object.keys(cur)) if (!(k in en)) r.error(`${l}.json: unknown key "${k}" (not in en.json)`, 'Remove it or add it to en.json.');
}

// Long texts per language (bio, legal pages)
const pages = path.join(root, 'src/content/pages');
for (const f of fs.readdirSync(path.join(pages, 'en'))) {
  for (const l of langs.slice(1)) if (!fs.existsSync(path.join(pages, l, f))) r.note(`Missing ${l}/${f}: visitors see the English text. Create src/content/pages/${l}/${f}.`);
}
// Localised fields inside content files ({ "en": …, "fr": … })
const content = path.join(root, 'src/content');
const fallbacks = {};
for (const f of walk(content).filter((f) => f.endsWith('.json') && !f.includes(`${path.sep}i18n${path.sep}`) && !f.includes(`${path.sep}examples${path.sep}`))) {
  const visit = (o, p) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.en === 'string' && !Array.isArray(o)) {
      for (const l of langs.slice(1)) if (!o[l]) (fallbacks[l] ??= []).push(`${path.relative(root, f)} → ${p}`);
      return;
    }
    for (const [k, v] of Object.entries(o)) visit(v, p ? `${p}.${k}` : k);
  };
  visit(JSON.parse(fs.readFileSync(f, 'utf8')), '');
}
for (const [l, list] of Object.entries(fallbacks)) r.note(`${l}: ${list.length} content field(s) fall back to English: ${list.join('; ')}`);
// Meaning: words that must not drift (src/content/i18n/_glossary.json), e.g. "grace" must never become "mercy"
const glossary = Object.entries(JSON.parse(fs.readFileSync(path.join(dir, '_glossary.json'), 'utf8'))).filter(([k]) => !k.startsWith('_')).map(([, v]) => v);
const meaning = (l, where, source, text) => {
  for (const g of glossary) if (new RegExp(`\\b${g.en}\\b`, 'i').test(source)) for (const w of g.never[l] ?? []) if (text.toLowerCase().includes(w.toLowerCase())) r.error(`${where} (${l}): "${w.trim()}" is not "${g.en}" (${g.not})`, `Use "${g.use[l]}". Word list: src/content/i18n/_glossary.json.`);
};
// Names stay exactly as they are in every language; Serbian is written in Cyrillic; one name for the Hall of Founders per language
const keep = ['Bleeding Debts 316', 'Debt Collectors', 'Mr. D.O.M.', 'Mr. D.I.P.', 'RUSH', 'Gray Gatz Be', 'InsurREXion (MANIA)', 'Killer Maze'];
const latinOk = /Bleeding Debts 316|bleedingdebts316\.com|Miss Vera Vexx|InsurREXion|Gray Gatz Be|cornucopium|“Rising up, standing straight\.”|(?:The )?Debt Collectors|Mr\. D\.\w\.\w\.|Killer Maze|JavaScript|Enter|Esc|SoundCloud|YouTube|Spotify|Ko-fi|PayPal|Patreon|Linktree|Instagram|Facebook|Samsung Internet|iPhone|Stripe|Brevo|Cloudflare|Turnstile|\.?zip|Blog|\{\w+\}|\b[A-Z0-9]{2,}\b/g;
for (const l of langs.slice(1)) for (const [k, v] of Object.entries(files[l])) {
  if (!en[k]) continue;
  for (const n of keep) if (en[k].includes(n) && !String(v).includes(n)) r.error(`${l}.json: "${k}" changes or drops the name "${n}": ${v}`, 'Names are never translated.');
  if (l === 'sr' && /[A-Za-zčćžšđ]{3,}/i.test(String(v).replace(latinOk, ''))) r.error(`sr.json: "${k}" is in Latin letters: ${v}`, 'The Serbian site is written in Cyrillic.');
}
for (const l of langs) {
  const stem = files[l]['support.wall'].split(' ').map((w) => w.slice(0, 4).toLowerCase()).filter((w) => w.length > 3);
  const n = files[l]['dom.nudge.support'].toLowerCase();
  if (!stem.every((w) => n.includes(w.slice(0, 3)))) r.error(`${l}.json: "dom.nudge.support" does not use the name "${files[l]['support.wall']}"`, 'One name for the Hall of Founders per language.');
}
let compared = 0;
for (const l of langs.slice(1)) {
  for (const [k, v] of Object.entries(files[l])) if (en[k]) { compared++; meaning(l, `${l}.json: ${k}`, en[k], String(v)); }
  const bio = path.join(pages, l, 'bio.md');
  if (fs.existsSync(bio)) meaning(l, `${l}/bio.md`, fs.readFileSync(path.join(pages, 'en/bio.md'), 'utf8'), fs.readFileSync(bio, 'utf8'));
}
for (const f of walk(content).filter((f) => f.endsWith('.json') && !/i18n|examples/.test(path.relative(content, f)))) {
  const visit = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.en === 'string') { for (const l of langs.slice(1)) if (typeof o[l] === 'string') { compared++; meaning(l, path.relative(root, f), o.en, o[l]); } return; }
    Object.values(o).forEach(visit);
  };
  visit(JSON.parse(fs.readFileSync(f, 'utf8')));
}
// Texts written on the admin page (posts, milestones, launch): translated in every language, numbers unchanged
const live = path.join(content, 'live-i18n');
const liveSrc = JSON.parse(fs.readFileSync(path.join(live, 'en.json'), 'utf8'));
const nums = (s) => (s.replace('ثماني', '8').match(/\d+/g) ?? []).sort().join();
for (const l of langs) {
  const own = JSON.parse(fs.readFileSync(path.join(live, `${l}.json`), 'utf8'));
  for (const [k, v] of Object.entries(liveSrc)) {
    if (!own[k]) r.error(`live-i18n/${l}.json: "${k}" is not translated`, 'Translate it from en.json (skill: translate-meaning).');
    else { if (nums(own[k]) !== nums(v)) r.error(`live-i18n/${l}.json: "${k}" has other numbers than the English`); meaning(l, `live-i18n/${l}.json: ${k}`, v, own[k]); }
  }
}
r.note(`Meaning: ${compared} translations compared with the word list.`);
r.finish();
