// Platform rules guard 🛡️: the original code-host account was suspended in November 2026, most likely for too much
// automation. This check makes sure the project can never drift back there. It runs in `npm run check` AND in
// Cloudflare's deploy gate (`npm run check:deploy`), so a change that breaks a rule is never deployed.
import fs from 'node:fs';
import path from 'node:path';
import { result, root } from './lib.mjs';

const r = result('rules', 'Platform rules: light automation only');
const read = (f) => (fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), 'utf8') : '');

// 1) One scheduled job at fixed times. Up to 6 wake-ups a day: 5 are the Promoter's posting slots (peak hours) where
// only the Courier publishes one queued post; every other bot still rests ≥ 8 hours (cooldowns in TEAM, checked below).
const wr = read('wrangler.jsonc');
const crons = JSON.parse((wr.match(/"crons"\s*:\s*(\[[^\]]*\])/) || [])[1] || '[]');
if (crons.length > 1) r.error(`wrangler.jsonc has ${crons.length} scheduled jobs`, 'Keep ONE schedule; add new bot work to worker/bots.js (TEAM) instead.');
for (const c of crons) {
  const [min, hour, dom, mon, dow] = c.trim().split(/\s+/);
  const fixed = (v) => /^\d+$/.test(v ?? '');
  const hours = (hour ?? '').split(',');
  const ok = fixed(min) && hours.every(fixed) && hours.length <= 6 && dom === '*' && mon === '*' && (dow === '*' || fixed(dow));
  if (!ok) r.error(`Schedule "${c}" is not a light fixed schedule`, 'Use one fixed minute and at most 6 fixed hours a day (e.g. "37 2,8,11,16,18,20 * * *").');
  // the Studio shows each post's real posting time from CRON_HOURS/CRON_MINUTE in worker/waves.js: keep them equal
  const wv = read('worker/waves.js');
  const wh = (wv.match(/CRON_HOURS = \[([^\]]*)\]/) || [])[1]?.split(',').map((x) => x.trim()).join(',');
  const wm = (wv.match(/CRON_MINUTE = (\d+)/) || [])[1];
  if (wh !== hours.join(',') || wm !== min) r.error(`worker/waves.js says the hive wakes at ${wh} :${wm} UTC, wrangler.jsonc at ${hours.join(',')} :${min}`, 'Change CRON_HOURS and CRON_MINUTE in worker/waves.js to match the cron, or the Studio shows wrong posting times.');
}

// 1b) Bot team: request budget per shift, and bots that touch other websites rest at least a week
const botsSrc = read('worker/bots.js');
const BUDGET = Number((botsSrc.match(/export const BUDGET = (\d+)/) || [])[1] || 999);
if (BUDGET > 45) r.error(`worker/bots.js BUDGET is ${BUDGET} requests per shift (limit 45; the free plan allows 50)`, 'Lower BUDGET.');
const team = [...botsSrc.matchAll(/\['(\w+)', (\d+), (\d+), (true|false)\]/g)].map(([, name, cd, cost, ext]) => ({ name, cd: +cd, cost: +cost, ext: ext === 'true' }));
for (const b of team) {
  if (b.cd < 8) r.error(`Bot ${b.name} has a ${b.cd}-hour cooldown`, 'Cooldowns are at least 8 hours.');
  if (b.ext && b.cd < 168 && !['herald', 'courier', 'connector', 'learner', 'trendScout', 'notionReader', 'meshWatch'].includes(b.name)) r.error(`Bot ${b.name} visits other websites every ${b.cd} hours`, 'Bots that touch other websites rest at least 168 hours (a week). Exceptions: herald (IndexNow), courier (publishes the band\'s own posts), connector (checks the band\'s own accounts once a day), learner (reads the band\'s own Instagram results once a day), trendScout (2 calls a day to YouTube\'s free official API + 1 to Bluesky\'s open search), notionReader (reads the band\'s own "Hive Learning" Notion page once a day), meshWatch (reads main of the band\'s own GitLab and Codeberg repositories, 2 calls per run).');
  if (b.cost > BUDGET) r.error(`Bot ${b.name} costs more than a whole shift`, 'Lower its requests.');
}

// 2) No CI pipelines or bots on any code host
for (const f of ['.gitlab-ci.yml', '.github/workflows', '.github/dependabot.yml', '.gitea/workflows', '.forgejo/workflows', '.woodpecker.yml', 'bitbucket-pipelines.yml']) {
  if (fs.existsSync(path.join(root, f))) r.error(`${f} exists: code-host automation is not allowed`, 'Delete it. Checks run in Cloudflare\'s build (npm run check:deploy) and the weekly job in worker/bots.js.');
}

// 3) Worker code: no timers, no automatic posting to social networks, bots identify themselves
const worker = fs.readdirSync(path.join(root, 'worker')).filter((f) => f.endsWith('.js')).map((f) => [f, read(`worker/${f}`)]);
for (const [f, src] of worker) {
  if (/\bsetInterval\s*\(/.test(src)) r.error(`worker/${f} uses setInterval`, 'No timers: work runs on requests or in the one weekly job.');
  const posting = src.match(/backend\.composio\.dev|graph\.(facebook|instagram)\.com|api\.(twitter|x)\.com|open\.tiktokapis\.com|business-api\.tiktok\.com|api\.linkedin\.com/);
  // The exceptions: worker/meta.js (the Studio publisher) and worker/composio.js (its Composio connection). They publish
  // only the band's own Studio queue: posts the band queued, and the Promoter's daily posts the band switched on
  // (admin page → 📅 Autopilot posting; band decision, Nov 2026). worker/x.js: the same publisher's direct X connection
  // (band decision, 20 Nov 2026: Composio's X login failed repeatedly; the band's own X app keys, Keys box).
  if (posting && !['meta.js', 'composio.js', 'x.js'].includes(f)) r.error(`worker/${f} calls ${posting[0]}`, 'The site never posts to social networks automatically; the band posts by hand (captions are only suggested).');
}
// The Courier is the only bot allowed to skip its rest (it publishes the band's queue at each posting slot, one post
// per wake-up); any other name-based bypass of the cooldowns is an error.
const bypass = [...botsSrc.matchAll(/name === '(\w+)' \|\| now - last/g)].map((m) => m[1]);
for (const n of bypass) if (n !== 'courier') r.error(`Bot ${n} skips its cooldown`, 'Only the Courier publishes at every wake-up; every other bot rests at least 8 hours.');
const bots = botsSrc;
if (!/User-Agent': UA/.test(bots) || !/const UA = '[^']*https?:\/\//.test(bots)) r.error('worker/bots.js: bots must send a User-Agent with the site address', 'Keep `const UA = \'…(+https://…)\'` and send it on every request.');

if (/fetch\([^)]*graph\.facebook\.com/.test(read('worker/bots.js'))) r.error('Bots call Meta directly', 'Only worker/meta.js (Studio items approved by the band) may publish.');
r.note(`Schedule: ${crons.join(', ') || 'none'}. Bot team: ${team.length} bots, max ${BUDGET} requests per shift; ${team.filter((b) => b.ext).length} touch other websites (weekly or rarer, except the IndexNow herald).`);
r.finish();
