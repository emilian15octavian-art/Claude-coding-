// 🌊 Global wave scheduler (CF-3, docs/plans/content-factory.md). Six Bucharest wave times a day, chosen so one band in
// Romania reaches Europe's morning, lunch, after-work and prime time plus the US East/West evening:
// 09:30, 13:15, 16:30, 19:45, 22:30 and 01:15 (the night after). Times are Europe/Bucharest wall-clock times, mapped to
// UTC through Intl (EET in winter, EEST in summer: never a hard-coded offset).
// Pace guard: 5.5 posts a day per connected account (6 on even day numbers, 5 on odd ones); a wave an account has no
// post for is filled until that account reaches the day's target. No account gets the same piece (primary asset) twice.
// Publishing: the Courier posts each wave item at the first hive wake-up at or after its wave time (the cron is fixed:
// `37 2,8,11,16,18,20 * * *` UTC, at most 6 hours a day by the platform rules), so `courierAt` and the delay are stored on
// every item and shown honestly. X is not a target (band decision, 2 Dec 2026).
export const TZ = 'Europe/Bucharest';
export const PACE = 5.5;
// priority: on a 5-post day the lowest-priority wave (16:30, the afternoon dip) is the one left out
export const WAVES = [
  { at: '09:30', format: 'carousel', audience: 'Europe morning commute (saves)', priority: 2 },
  { at: '13:15', format: 'reel', audience: 'Europe lunch break', priority: 3 },
  { at: '16:30', format: 'carousel', audience: 'Europe afternoon, US East morning', priority: 6 },
  { at: '19:45', format: 'reel', audience: 'Europe prime time', priority: 1 },
  { at: '22:30', format: 'reel', audience: 'Europe late night, US East afternoon', priority: 4 },
  { at: '01:15', format: 'reel', audience: 'US East evening, US West afternoon', nextDay: true, priority: 5 },
];
export const CRON_HOURS = [2, 8, 11, 16, 18, 20];
export const CRON_MINUTE = 37;
export const NO_TARGET = new Set(['x', 'twitter']);

// minutes east of UTC for a time zone at an instant (Intl, so daylight saving time is always right)
export const zoneOffset = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60e3) * 60e3) / 60e3);
};
// a wall-clock time in a zone → UTC milliseconds (two rounds settle the offset on DST-change days)
export const zonedToUtc = (date, hhmm, tz = TZ) => {
  const [y, m, d] = date.split('-').map(Number), [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let ms = wall - zoneOffset(wall, tz) * 60e3;
  ms = wall - zoneOffset(ms, tz) * 60e3;
  return ms;
};
export const localTime = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat(tz.startsWith('America/') ? 'en-US' : 'en-GB', { timeZone: tz, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { time: `${p.hour}:${p.minute}`, zone: p.timeZoneName };
};
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const bucharestDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

// the first hive wake-up at or after a time (the fixed cron, UTC)
export const courierRun = (ms) => {
  const d = new Date(ms);
  for (let day = 0; day < 2; day++) for (const h of CRON_HOURS) {
    const run = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + day, h, CRON_MINUTE);
    if (run >= ms) return run;
  }
  return null;
};

// Studio (task WHEN): the Courier's own pick, replayed wake-up by wake-up (worker/meta.js `due`), so the queue shows
// when each post REALLY goes out. Display only: nothing is stored. Per queued post:
//   postsAt   the wake-up that posts it (one post per wake-up, plus a missed, flex or same-wave post riding along)
//   pushedBy  ids of the posts that take the wake-up it was due at, so it is pushed to a later one
//   willSkip  why it never goes out (more than a day late, or an autopilot post more than 2 h past its slot)
// Platforms already done (a Facebook post scheduled natively at its exact time counts as done) are left out.
// Held/proposed/waiting posts get `ifApproved`: the wake-up they would get if the band approved them now.
// Not modelled: the request meter deferring a second post, and accounts that are disconnected.
const pendingOn = (x) => (x.platforms ?? []).filter((p) => !x.results?.[p]?.ok && !x.results?.[p]?.skipped);
export const markWakes = (list, now = Date.now()) => {
  const rows = list.map((x) => ({ ...x }));
  const run0 = courierRun(now);
  const left = rows.filter((x) => x.status === 'queued' && pendingOn(x).length && Number.isFinite(Date.parse(x.when)));
  const firstWake = new Map(left.map((x) => [x, courierRun(Math.max(Date.parse(x.when), now))]));
  for (let w = run0, n = 0; left.length && w && n < 400; n++) {
    // jump straight to the next wake-up where something is due (a post months ahead costs one step, not hundreds)
    const soonest = Math.min(...left.map((x) => Date.parse(x.when)));
    if (soonest > w) w = courierRun(soonest);
    // the stale rules at this wake-up
    for (const x of [...left]) {
      const reached = (x.platforms ?? []).some((p) => x.results?.[p]?.ok && !x.results[p].scheduled);
      const late = w - Date.parse(x.by === 'promoter' ? (x.courierAt ?? x.when) : x.when);
      if (x.by === 'promoter' && late > 2 * 36e5) {
        if (!reached && late <= 12 * 36e5 && new Date(x.when).getUTCDate() === new Date(w).getUTCDate()) { x.missedAt = w; continue; }
        x.willSkip = 'more than 2 hours past its autopilot slot (the next slot has its own post)';
      } else if (x.by !== 'promoter' && !reached && late > 24 * 36e5) x.willSkip = 'more than a day late';
      if (x.willSkip) left.splice(left.indexOf(x), 1);
    }
    const due = left.filter((x) => Date.parse(x.when) <= w)
      .sort((a, c) => (c.missedAt === w ? 1 : 0) - (a.missedAt === w ? 1 : 0) || Date.parse(a.when) - Date.parse(c.when));
    const go = due.filter((x, k, all) => k === 0 || ((x.by === 'promoter' && (x.slot === 5 || x.missedAt === w)) || all[0].missedAt === w || (x.wave != null && x.wave === all[0].wave && x.waveDay === all[0].waveDay))).slice(0, 2);
    for (const x of go) { x.postsAt = new Date(w).toISOString(); left.splice(left.indexOf(x), 1); }
    for (const x of due) if (!go.includes(x) && firstWake.get(x) === w) x.pushedBy = go.map((y) => y.id);
    w = courierRun(w + 60e3);
  }
  for (const x of rows) {
    delete x.missedAt;
    if (['proposed', 'held', 'waiting'].includes(x.status) && Date.parse(x.when) > now) x.ifApproved = new Date(courierRun(Math.max(Date.parse(x.when), now))).toISOString();
  }
  return rows;
};

// one wave day (Bucharest date) → its six waves with UTC times, the Courier's wake-up and the delay
export const waveTimes = (date) => WAVES.map((w, i) => {
  const ms = zonedToUtc(w.nextDay ? addDays(date, 1) : date, w.at);
  const run = courierRun(ms);
  return { wave: i, day: date, at: w.at, format: w.format, audience: w.audience, priority: w.priority, utc: new Date(ms).toISOString(), ms, courierAt: new Date(run).toISOString(), delayMin: Math.round((run - ms) / 60e3) };
});
// the same waves in other zones (table for the band and the tests)
export const waveTable = (date, zones = ['UTC', 'Europe/London', 'America/New_York', 'America/Los_Angeles']) => waveTimes(date).map((w) => ({ bucharest: w.at, ...Object.fromEntries(zones.map((z) => { const l = localTime(w.ms, z); return [z, `${l.time} ${z === 'UTC' ? 'UTC' : l.zone}`]; })) }));

// pace: 6 on even day numbers, 5 on odd ones = 5.5 a day on average
const dayNumber = (date) => Math.floor(Date.parse(`${date}T00:00:00Z`) / 864e5);
export const paceTarget = (date) => (dayNumber(date) % 2 === 0 ? 6 : 5);
export const activeWaves = (date) => WAVES.map((w, i) => ({ ...w, i })).sort((a, b) => a.priority - b.priority).slice(0, paceTarget(date)).map((w) => w.i).sort((a, b) => a - b);

const onAccount = (x, p) => (x.platforms ?? []).includes(p) && x.status !== 'skipped' && x.status !== 'failed' && !x.results?.[p]?.skipped;
// Pace guard: which (wave, accounts) still need a post on a wave day. Existing posts count toward an account's day
// (any author); wave items also occupy their wave. Returns [{ wave, day, accounts }].
export const planFills = ({ date, accounts, list = [] }) => {
  const waves = waveTimes(date), active = activeWaves(date), target = paceTarget(date);
  const start = waves[0].ms - 36e5, end = waves[5].ms + 36e5;
  const fills = new Map();
  for (const p of accounts) {
    if (NO_TARGET.has(p)) continue;
    const mine = list.filter((x) => onAccount(x, p) && (x.waveDay === date || (x.waveDay == null && Date.parse(x.when) >= start && Date.parse(x.when) <= end)));
    const taken = new Set(mine.filter((x) => x.waveDay === date).map((x) => x.wave));
    let need = Math.max(0, target - mine.length);
    for (const w of active) {
      if (!need) break;
      if (taken.has(w)) continue;
      fills.set(w, [...(fills.get(w) ?? []), p]); need--;
    }
  }
  return [...fills.entries()].sort((a, b) => a[0] - b[0]).map(([wave, accs]) => ({ wave, day: date, accounts: accs }));
};

// pieces each account already got (30 days): the primary asset of every post that reached or targets it
export const piecesByAccount = (list = [], now = Date.now()) => {
  const m = new Map();
  for (const x of list) {
    const key = x.piece ?? x.assets?.[0];
    if (!key || Date.parse(x.when) < now - 30 * 864e5 || x.status === 'skipped') continue;
    for (const p of x.platforms ?? []) { if (!m.has(p)) m.set(p, new Set()); m.get(p).add(key); }
  }
  return m;
};

// 🏭 The wave factory: drafts the waves of the next 24 hours for every connected account (the Promoter runs it when
// the band switches waves on; the War Room's "Fill next 24 h" calls the same thing). Deterministic: templates from the
// real assets → coach → viral exam; no AI call, so it costs nothing of the Promoter's TEAM budget.
export const fillWaves = async (env, health, origin, { now = Date.now(), platforms = [], list: given = null } = {}) => {
  const { promoTemplate, postGuard, oneAsk, genreOf, PROMO_THEMES } = await import('./bots.js');
  const { pickAssets, assetById } = await import('./assetbrain.js');
  const { coach, gradeCard, GRADE_BAR } = await import('./grader.js');
  const { examAndFix } = await import('./viral.js');
  const list = given ?? (await env.WALL.get('studio', 'json')) ?? [];
  const accounts = platforms.filter((p) => !NO_TARGET.has(p));
  if (!accounts.length) return { ok: true, made: 0, waiting: 0, summary: 'Waves: no account connected' };
  const used = piecesByAccount(list, now);
  const days = [bucharestDate(now - 864e5), bucharestDate(now), bucharestDate(now + 864e5)];
  const fills = days.flatMap((date) => planFills({ date, accounts, list }).map((f) => ({ ...f, w: waveTimes(date)[f.wave] }))).filter((f) => f.w.ms > now && f.w.ms <= now + 864e5);
  const abs = (u) => new URL(u, origin).toString();
  const songs = health?.songs ?? [];
  let made = 0, waiting = 0; const skipped = [];
  for (const [n, f] of fills.entries()) {
    const k = Math.floor(f.w.ms / 36e5) + n;
    const song = songs.length ? songs[k % songs.length] : null;
    const theme = PROMO_THEMES[k % PROMO_THEMES.length];
    const designed = f.w.format === 'carousel' ? (health?.carousels ?? []).find((c) => c.theme === theme) : null;
    const format = designed ? 'carousel' : 'reel';
    const exclude = [...new Set(f.accounts.flatMap((p) => [...(used.get(p) ?? [])]))];
    const assets = pickAssets({ theme, song, format, k, exclude });
    const piece = assets[0]?.id;
    if (!piece || exclude.includes(piece) || (format === 'reel' && assets[0].kind !== 'clip')) { skipped.push(`${f.w.at} ${f.day}: no fresh ${format} piece for ${f.accounts.join(', ')}`); continue; }
    const clip = format === 'reel' ? assets[0] : null;
    const media = clip ? { url: abs(clip.path), type: 'video' } : { url: abs(designed.variants[k % designed.variants.length][0]), type: 'carousel', urls: designed.variants[k % designed.variants.length].map(abs) };
    const track = assets.find((a) => a.kind === 'track') ?? (assets[0].song ? assetById(`track:${assets[0].song}`) : null);
    const facts = { why: '', comic: '', verse: '"For God so loved the world…" (John 3:16)', song: track?.title || song?.title || 'our new single', feature: '8 free games on our site', genre: genreOf({ genre: track?.genre }) };
    const draft = oneAsk(postGuard(promoTemplate(theme, facts, format === 'carousel' ? 'carousel' : 'single')) ?? '', k);
    const c = await coach({ text: draft, media, assets: assets.map((a) => a.id) }, { assets, k });
    const text = postGuard(c.text) ?? draft;
    const item = { text, captions: {}, media };
    const ex = examAndFix(item, k);
    const ok = c.passed && ex.passed;
    const post = {
      id: `${now.toString(36)}w${f.wave}${f.day.replace(/-/g, '')}${n}`, created: new Date(now).toISOString(), by: 'promoter', factory: true, theme, kind: format,
      wave: f.wave, waveDay: f.day, waveAt: f.w.utc, courierAt: f.w.courierAt, delayMin: f.w.delayMin, when: f.w.utc, piece, assets: assets.map((a) => a.id),
      grade: { ...gradeCard(c.grade, c.grade, c.passes), before: c.before }, text: item.text, captions: item.captions, media, ...(clip?.poster ? { poster: abs(clip.poster) } : {}),
      platforms: [...f.accounts], autoTargets: false, status: ok ? 'queued' : 'waiting',
      ...(ok ? {} : { waiting: { why: c.passed ? ex.issues.join('; ') : `content-quality grade ${c.after}/100 is below the bar of ${GRADE_BAR}`, at: new Date(now).toISOString() } }), results: {},
    };
    for (const p of f.accounts) { if (!used.has(p)) used.set(p, new Set()); used.get(p).add(piece); }
    list.push(post);
    if (ok) made++; else waiting++;
  }
  if (!given) await env.WALL.put('studio', JSON.stringify(list.slice(-150)));
  const late = fills.filter((f) => f.w.delayMin > 45).length;
  return { ok: made > 0 || !fills.length, made, waiting, list, summary: `Waves: ${made} post(s) queued for the next 24 h on ${accounts.join(', ')}${waiting ? `; ${waiting} waiting below the grade bar` : ''}${skipped.length ? `; ${skipped.length} wave(s) left empty: ${skipped.join(' | ')}` : ''}${!fills.length ? ' (every connected account already has its waves)' : ''}${late ? `; ${late} wave(s) go out more than 45 min after the wave time (fixed cron wake-ups)` : ''}` };
};
