// Weekly self-check 🐒 (Cloudflare Cron Trigger, free plan): runs inside Cloudflare, once a week.
// It replaces the old code-host bots, which were far too frequent. Keep it light:
// a few internal page loads, one AI test, one storage test and one request per band profile link.
// The report is saved in KV and shown on the admin page (/admin/).

// all 14 home pages + key journeys (ZT, 23 Dec: the experience guard's "unreachable page" part, live side)
const PAGES = ['/en/', '/fr/', '/ro/', '/it/', '/es/', '/ar/', '/ru/', '/el/', '/de/', '/nl/', '/pl/', '/hu/', '/bg/', '/sr/', '/en/gallery/', '/en/music/', '/en/videos/', '/en/news/', '/en/contact/', '/palace/', '/play/', '/fan/', '/admin/'];
export const COMIC_LATE_DAYS = 31; // the band promised one episode a month (same bar as scripts/checks/experience.mjs)
const UA = 'Mozilla/5.0 (compatible; BleedingDebts316-SiteCheck/1.0; weekly link check)';

export const runChecks = async (env, origin = 'https://claude-coding.bleedingdebts316.workers.dev', { weekly = false, links: checkLinks = true } = {}) => {
  const started = Date.now();
  const problems = [];
  const warnings = [];
  const asset = (path) => env.ASSETS.fetch(new Request(new URL(path, origin)));

  // 1) Pages (served from Cloudflare's own storage, no outside traffic)
  let pagesOk = 0;
  for (const p of PAGES) {
    try { const r = await asset(p); if (r.ok) pagesOk++; else problems.push(`Page ${p} answers ${r.status}`); }
    catch (e) { problems.push(`Page ${p} failed: ${String(e).slice(0, 80)}`); }
  }

  // 2) Build info + profile links
  let health = {};
  try { health = await (await asset('/health.json')).json(); } catch { warnings.push('health.json missing (it comes back with the next build)'); }
  const links = Array.isArray(health.links) && checkLinks ? health.links.slice(0, 15) : [];
  let linksOk = 0;
  for (const url of links) {
    try {
      const r = await fetch(url, { method: 'GET', redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
      if (r.ok) linksOk++;
      else if (r.status === 404 || r.status === 410) problems.push(`Profile link looks gone (${r.status}): ${url}`);
      else { linksOk++; if (r.status >= 500) warnings.push(`Profile link temporarily failing (${r.status}): ${url}`); } // 403/429: the site blocks bots, not a broken link
    } catch { warnings.push(`Profile link did not answer: ${url}`); }
  }

  // 3) Fan wall storage
  let wall = 'not set up';
  if (env.WALL) {
    try { const idx = (await env.WALL.get('index', 'json')) ?? []; wall = `ok (${idx.length} posts)`; }
    catch { problems.push('Fan wall storage (KV) is not readable'); wall = 'error'; }
  }

  // 4) Mr. D.O.M. (Workers AI)
  let dom = 'no AI binding';
  if (env.AI) {
    try {
      const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', { messages: [{ role: 'user', content: 'Reply with the single word: banana' }], max_tokens: 5 });
      dom = /banana/i.test(String(out?.response ?? '')) ? 'ok' : 'answered oddly';
      if (dom !== 'ok') warnings.push('Mr. D.O.M. AI answered oddly (the FAQ fallback still works)');
    } catch (e) { dom = 'AI unavailable'; warnings.push(`Mr. D.O.M. AI unavailable (FAQ fallback in use): ${String(e?.message || e).slice(0, 80)}`); }
  }

  // 4b) Comic: the newest episode's date comes from the build (health.json comicNewest); late = a problem the desk shows
  if (health.comicNewest) {
    const cAge = Math.floor((Date.now() - Date.parse(health.comicNewest)) / 864e5);
    if (cAge > COMIC_LATE_DAYS) problems.push(`Comic late: the newest episode is ${cAge} days old (the band promised one a month): write the next one in src/lib/comics.ts`);
  }

  // 5) Monthly update reminder: the site should be rebuilt/updated at least every 45 days
  const age = health.builtAt ? (Date.now() - Date.parse(health.builtAt)) / 864e5 : 0;
  if (age > 45) warnings.push(`Last update was ${Math.round(age)} days ago: ask Claude for the monthly update (libraries, dates, copyright year)`);

  // 6) Ko-fi setup reminder (ticked off on the admin page)
  if (env.WALL) {
    const todo = (await env.WALL.get('todo', 'json')) ?? {};
    if (!todo.kofi) warnings.push('Ko-fi: finish the setup (payments, €5 per coffee, thank-you message), then tick it off in the to-do box');
  }

  // 7) Admin key reminder
  if (!env.ADMIN_KEY) warnings.push('ADMIN_KEY is not set: you cannot post on the fan wall yet');

  const report = {
    date: new Date().toISOString(), ms: Date.now() - started,
    status: problems.length ? 'problems' : warnings.length ? 'warnings' : 'ok',
    builtAt: health.builtAt ?? null, commit: health.commit ?? null, photos: health.content?.photos ?? null,
    pages: `${pagesOk}/${PAGES.length}`, links: `${linksOk}/${links.length}`, wall, dom, problems, warnings,
  };
  // Profile links are checked by the Link keeper bot on its own (weekly) cooldown: reuse its last result
  if (env.WALL) {
    if (checkLinks) await env.WALL.put('links-last', JSON.stringify({ links: report.links, problems: problems.filter((p) => p.startsWith('Profile')), warnings: warnings.filter((w) => w.startsWith('Profile')) }));
    else {
      const last = await env.WALL.get('links-last', 'json');
      if (last) { report.links = last.links; report.problems.push(...last.problems); report.warnings.push(...last.warnings); }
      report.status = report.problems.length ? 'problems' : report.warnings.length ? 'warnings' : 'ok';
    }
  }
  if (env.WALL) {
    await env.WALL.put('report', JSON.stringify(report));
    const hist = (await env.WALL.get('report-history', 'json')) ?? [];
    await env.WALL.put('report-history', JSON.stringify([{ date: report.date, status: report.status }, ...hist].slice(0, 12)));
  }
  if (weekly && env.WALL) {
    // Keep last week's fan wall numbers with the report, then start counting again
    report.lastWeek = (await env.WALL.get('stats', 'json')) ?? { comments: 0, blocked: 0 };
    await env.WALL.put('report', JSON.stringify(report));
    await env.WALL.put('stats', JSON.stringify({ comments: 0, blocked: 0 }));
  }
  return report;
};
