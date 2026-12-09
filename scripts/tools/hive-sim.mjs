// Simulated hive check before shipping: runs the 🛡️ Guard squad and the Improver against the freshly built dist/
// (simulated Cloudflare storage and AI, no outside requests) and prints what each would report on the live site.
// Usage: npm run hive:sim   (after npm run build)
import { makeEnv } from '../checks/mock-cf.mjs';
const { mergeWatch, runBots, TEAM } = await import('../../worker/bots.js');
const origin = 'https://claude-coding.bleedingdebts316.workers.dev';
const env = makeEnv();
const squad = ['optimiser', 'improver', 'sentinel', 'seoAuditor', 'medic']; // Sentry reads headers Cloudflare adds: checked live and by the security check
// mark every other bot as just-run so the shift runs only the squad
const now = new Date().toISOString();
await env.WALL.put('bots', JSON.stringify({ results: Object.fromEntries(TEAM.filter(([n]) => !squad.includes(n)).map(([n]) => [n, { date: now, ok: true, summary: 'x' }])) }));
const full = await mergeWatch(env, origin, { force: true });
const shift = await runBots(env, origin, {});
let bad = 0;
const line = (name, r) => { if (!r) return; if (r.ok === false) bad++; console.log(`${r.ok === false ? '❌' : '✅'} ${name}: ${r.summary}`); };
line('mergeWatch (full)', full);
for (const n of squad) line(n, shift.results[n]);
const desk = (await env.WALL.get('claude-desk', 'json')) ?? [];
for (const j of desk) console.log(`   📝 desk (${j.by}): ${j.text.slice(0, 220)}`);
console.log(bad ? `\n${bad} squad report(s) need attention before shipping.` : '\nHive squad: all clear.');
process.exit(bad ? 1 : 0);
