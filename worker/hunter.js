// 🏹 Hunter: watches public open-source references for features and organic-reach patterns the hive could adopt, and
// files them on the Claude desk as findings. Read-only and public only: ideas and patterns, never code, names, art or
// UI (AGPL repos = read only; CC BY-NC assets = never reused). Licences and patterns: .claude/supervisor/REFS.md §4–6.
// Bot `hunter` (worker/bots.js TEAM: 168 h cooldown, 3 requests, touches other websites): each run asks GitHub's public
// REST API for the metadata of 3 references in turn (last push, licence, archived), files a desk finding when one has
// new activity since the last look, and files each recorded pattern once. arcuspantheon.com asks AI agents to stay out
// (its robots.txt / llms.txt): the bot never visits it; viryl.studio is recorded from one manual look at its landing.
//
// Admin API (behind the admin gate, worker/hivecmd.js):
//   GET /api/fans/admin/hunter → { refs: [{ id, name, url, licence, use, patterns, seen: { pushed, licence, at } | null }],
//        filed: [ids], lastRun: { at, checked, summary } | null }
export const REFS = [
  { id: 'openpost', name: 'clawnify/OpenPost', repo: 'clawnify/OpenPost', licence: 'MIT', use: 'patterns',
    patterns: ['Publish once, exactly once per channel: a channel that already went out is never sent again on retry or edit', 'Retry only what failed, with the platform\'s own reason shown next to the retry button', 'Failed and partial posts stay counted as "needs attention" until the band deals with them'] },
  { id: 'trypost', name: 'trypostit/trypost', repo: 'trypostit/trypost', licence: 'AGPL-3.0 (read only)', use: 'ideas only',
    patterns: ['Reusable signature blocks (hashtags + call to action) picked per post instead of retyped', 'Approval step: bot drafts wait for one-tap approve/reject (we have held/approve; a per-reason filter in the Studio would help)', 'Webhook-style events when a post is created, published or fails (for us: a desk line per failure, no outside service)'] },
  { id: 'postiz', name: 'gitroomhq/postiz-app', repo: 'gitroomhq/postiz-app', licence: 'AGPL-3.0 (read only)', use: 'ideas only',
    patterns: ['Pre-flight token refresh before each publishing run, then save the refreshed connection', 'Per-provider analytics read-back behind one interface (we read Instagram through the Learner; same shape for other platforms)'] },
  { id: 'mixpost', name: 'inovector/mixpost', repo: 'inovector/mixpost', licence: 'MIT (Packagist metadata)', use: 'patterns',
    patterns: ['Self-hosted social media management: one composer, per-account versions, calendar and queue (we keep it in the admin Studio, free)'] },
  { id: 'beatsync', name: 'ZiadAbdelkarim/beat-synced-edit', repo: 'ZiadAbdelkarim/beat-synced-edit', licence: 'MIT', use: 'patterns',
    patterns: ['Plan JSON separate from the render (beat map → clip tags → edit plan → render): deterministic, reviewable reels', 'Effects at beat timestamps (flash on drops, punch-in) for the Hook Reel studio'] },
  { id: 'lyricreel', name: 'malilion/lyricreel', repo: 'malilion/lyricreel', licence: 'code MIT, assets CC BY-NC 4.0 (never reuse assets)', use: 'patterns',
    patterns: ['Monotonic alignment of word timestamps to the band\'s lyric sheet so repeated choruses never swap', 'Render review stills before the full render, fix, then render (cheap QA for lyric reels)'] },
  { id: 'fizx', name: 'AmMoPy/FIZX', repo: 'AmMoPy/FIZX', licence: 'MIT', use: 'patterns',
    patterns: ['Audio analysis (FFT) in a Web Worker so the page stays smooth; export as one offline file'] },
];
// Organic reach patterns recorded from public pages (one manual look; the bot does not visit these sites).
export const SITE_PATTERNS = [
  { id: 'viryl', name: 'viryl.studio (public landing)', patterns: ['Song in, many short variants out: pick the 30 s to push, then change one layer (hook text, text style, footage) per variant', 'First song free, no card: the free entry point is the headline'] },
  { id: 'arcus', name: 'arcuspantheon.com (public landing)', patterns: ['humans.txt and source comments as a small reward for curious fans (our version must be original)', 'It asks AI agents to stay out (robots.txt, llms.txt): respected, never crawled by the hive'] },
];
const KEY = 'hunter';
const UA = 'BleedingDebts316-site-bot/1.0 (+https://claude-coding.bleedingdebts316.workers.dev/)';
export const PER_RUN = 3; // = the bot's TEAM cost
export const SEED_PER_RUN = 5;

export const hunterState = async (env) => {
  const st = (await env.WALL.get(KEY, 'json')) ?? {};
  return {
    refs: REFS.map((r) => ({ id: r.id, name: r.name, url: `https://github.com/${r.repo}`, licence: r.licence, use: r.use, patterns: r.patterns, seen: st.seen?.[r.id] ?? null })),
    sites: SITE_PATTERNS, filed: st.filed ?? [], lastRun: st.lastRun ?? null,
  };
};

export const hunter = async (env, now = Date.now()) => {
  const st = (await env.WALL.get(KEY, 'json')) ?? {};
  st.seen ??= {}; st.filed ??= [];
  const { deskAdd } = await import('./desk.js');
  // 1) every recorded pattern becomes one desk finding, once (at most SEED_PER_RUN a run, so the desk is not flooded)
  let seeded = 0;
  for (const r of [...REFS, ...SITE_PATTERNS]) for (const [i, p] of r.patterns.entries()) {
    const id = `hunter-${r.id}-${i}`;
    if (st.filed.includes(id) || seeded >= SEED_PER_RUN) continue;
    await deskAdd(env, `🏹 Hunter (${r.name}${r.licence ? `, ${r.licence}` : ''}): ${p}. Adopt as our own idea only (no code, names, art or UI copied); decide and add it to TASKS.md if worth it.`, 'hunter', id);
    st.filed.push(id); seeded++;
  }
  // 2) three references per run, in turn: new activity since the last look → a finding to re-read it
  const start = Number(st.next) || 0, picked = [], news = [];
  let failed = 0;
  for (let k = 0; k < PER_RUN; k++) picked.push(REFS[(start + k) % REFS.length]);
  for (const r of picked) {
    try {
      const res = await fetch(`https://api.github.com/repos/${r.repo}`, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
      if (!res.ok) { failed++; continue; } // rate-limited or moved: looked at again on its next turn
      const d = await res.json();
      const seen = { pushed: d.pushed_at ?? null, licence: d.license?.spdx_id ?? null, archived: !!d.archived, at: new Date(now).toISOString() };
      const before = st.seen[r.id];
      if (before?.pushed && seen.pushed && seen.pushed !== before.pushed) {
        news.push(r.name);
        await deskAdd(env, `🏹 Hunter: ${r.name} changed (last push ${seen.pushed.slice(0, 10)}${seen.licence && seen.licence !== before.licence ? `, licence now ${seen.licence}` : ''}). Re-read its README/changelog for patterns (${r.licence}); record them in .claude/supervisor/REFS.md.`, 'hunter', `hunter-${r.id}-${seen.pushed.slice(0, 10)}`);
      }
      st.seen[r.id] = seen;
    } catch { failed++; } // network error: this reference is looked at again on its next turn
  }
  st.next = (start + PER_RUN) % REFS.length;
  const summary = `Checked ${picked.length - failed}/${picked.length} references (${picked.map((r) => r.id).join(', ')})${news.length ? `; new activity: ${news.join(', ')}` : ''}${seeded ? `; ${seeded} pattern finding(s) filed on the desk` : ''}${failed ? `; ${failed} not reachable (next turn)` : ''}`;
  st.lastRun = { at: new Date(now).toISOString(), checked: picked.map((r) => r.id), summary };
  await env.WALL.put(KEY, JSON.stringify(st));
  return { ok: true, summary };
};
