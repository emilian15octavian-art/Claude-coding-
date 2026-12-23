// Which texts on the live site (posts, milestones, launch title) have no translation yet? Usage: npm run live:missing
// Exit 1 when something is missing. Then: add the original to src/content/live-i18n/_source.json and the translation to every <lang>.json.
import fs from 'node:fs';
const B = process.env.SITE_URL || 'https://bleedingdebts316.com';
const known = new Set(Object.values(JSON.parse(fs.readFileSync('src/content/live-i18n/_source.json', 'utf8'))));
const get = async (p) => { const r = await fetch(`${B}/api/${p}`); if (!r.ok) throw new Error(`${p}: HTTP ${r.status}`); return r.json(); };
const [news, ms, la] = await Promise.all([get('wall/news'), get('milestones'), get('launch')]);
const texts = [...(news.posts ?? []).flatMap((p) => [p.title, p.text]), ...(ms.milestones ?? []).flatMap((m) => [m.title, m.reward]), la.launch?.title].filter(Boolean);
const missing = texts.filter((t) => !known.has(t));
console.log(missing.length ? `${missing.length} of ${texts.length} live texts have no translation:\n${missing.map((t) => `- ${JSON.stringify(t)}`).join('\n')}` : `All ${texts.length} live texts are translated.`);
process.exit(missing.length ? 1 : 0);
