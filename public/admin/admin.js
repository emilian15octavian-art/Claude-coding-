// Fan wall admin: post messages, photos, videos (with a simple editor) and reel links; delete posts
// and comments; site health; to-do list. The key is the ADMIN_KEY secret set in Cloudflare; it is only
// kept on this device if "Remember" is ticked.
(() => {
  const $ = (id) => document.getElementById(id);
  let key = '';
  try { key = localStorage.getItem('bd316-admin') || ''; } catch { key = ''; }
  // a saved key means "Remember" was ticked: show it ticked, or the next login would delete the saved key (browsers do
  // not always restore a checkbox on reload, e.g. pages run by the admin service worker)
  if (key && $('remember')) $('remember').checked = true;
  // the key that is logged in right now, for the other admin tools (Lab AI helper); kept in memory only, never in storage
  Object.defineProperty(window, 'bd316AdminKey', { get: () => key, configurable: true });
  const api = (path, opts = {}) => fetch(path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`, ...(opts.headers || {}) } });
  // for calls whose answer is not needed: the body is still read, so the request finishes and frees its connection
  const send = async (path, opts) => { const r = await api(path, opts); await r.json().catch(() => ({})); return r; };
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  // one request per tap: the button is disabled (aria-busy) while its request runs, so a double tap never sends twice
  const busy = (btn, fn) => async (...args) => {
    if (btn.disabled) return undefined;
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try { return await fn(...args); } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
  };
  const onTap = (btn, fn) => btn.addEventListener('click', busy(btn, fn));
  const MAX_VIDEO = 24 * 1024 * 1024;
  const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

  // ---------- posts list ----------
  const load = async () => {
    const d = await (await api('/api/wall/admin/list', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const box = $('posts');
    box.replaceChildren();
    fillMedia(d.posts);
    if (!d.posts?.length) { box.append(el('p', 'No posts yet.', 'muted')); return; }
    for (const p of d.posts) {
      const card = el('article', null, 'post');
      const meta = el('small', new Date(p.date).toLocaleString(), 'muted');
      card.append(meta);
      const tags = el('div');
      if (p.onWall) tags.append(el('span', 'Fan wall', 'tag'));
      if (p.onVideos) tags.append(el('span', 'Videos page', 'tag'));
      if (p.embed) tags.append(el('span', `${p.embed.service} link`, 'tag'));
      if (p.video) tags.append(el('span', 'Video', 'tag'));
      card.append(tags);
      if (p.text) card.append(el('p', p.text));
      if (p.image) { const i = el('img'); i.src = p.image; i.alt = ''; card.append(i); }
      if (p.video) { const v = el('video'); v.src = p.video.src; v.controls = true; v.playsInline = true; v.preload = 'metadata'; card.append(v); }
      if (p.embed) { const a = el('a', `Open on ${p.embed.service}`); a.href = p.embed.url; a.target = '_blank'; a.rel = 'noopener'; card.append(a); }
      card.append(el('p', Object.entries(p.reactions).map(([e, n]) => `${e} ${n}`).join('   '), 'muted'));
      for (const c of p.comments) {
        const row = el('div', null, 'comment');
        row.append(el('span', `${c.name}: ${c.text}`));
        const del = el('button', 'Delete', 'ghost');
        del.type = 'button';
        onTap(del, async () => { if (confirm('Delete this comment?')) { await send(`/api/wall/admin/comment/${p.id}/${c.id}`, { method: 'DELETE' }); load(); } });
        row.append(del);
        card.append(row);
      }
      const capBtn = el('button', '✍️ Captions', 'ghost'); capBtn.type = 'button';
      const capOut = el('pre', null, 'caption'); capOut.hidden = true;
      capBtn.addEventListener('click', () => caption(p.text, p.video || p.embed ? 'video / reel' : p.image ? 'photo' : 'text post', capOut, capBtn));
      const shareBtn = el('button', '📤 Share to socials', 'ghost'); shareBtn.type = 'button';
      shareBtn.addEventListener('click', async () => {
        const file = p.video ? await fileFrom(p.video.src, `bleedingdebts316.${p.video.type.includes('webm') ? 'webm' : 'mp4'}`)
          : p.image ? await fileFrom(p.image, 'bleedingdebts316.jpg') : null;
        shareSocial({ text: p.text, caption: capOut.hidden ? p.caption : capOut.textContent, file, link: p.embed?.url }, shareBtn);
      });
      card.append(capBtn, capOut, shareBtn);
      const delPost = el('button', 'Delete post', 'ghost');
      delPost.type = 'button';
      onTap(delPost, async () => { if (confirm('Delete this post and its comments?')) { await send(`/api/wall/admin/post/${p.id}`, { method: 'DELETE' }); load(); } });
      card.append(delPost);
      box.append(card);
    }
  };

  // ---------- site health ----------
  const showReport = (r, history = [], stats = null) => {
    const box = $('health');
    box.replaceChildren();
    if (!r) { box.append(el('p', 'No check has run yet. Tap "Run check now".', 'muted')); return; }
    const icon = { ok: '✅ All good', warnings: '🟡 Small things to look at', problems: '🔴 Something needs fixing' }[r.status] || r.status;
    box.append(el('p', icon), el('small', `Checked ${new Date(r.date).toLocaleString()}`, 'muted'));
    const ul = el('ul');
    [['Pages', r.pages], ['Profile links', r.links], ['Fan wall', r.wall], ['Mr. D.O.M.', r.dom], ['Photos', r.photos],
      ['Last build', r.builtAt ? new Date(r.builtAt).toLocaleString() : 'unknown']].forEach(([k, v]) => ul.append(el('li', `${k}: ${v ?? '—'}`)));
    if (stats) ul.append(el('li', `Comments this week: ${stats.comments} (blocked by Mr. D.O.M.: ${stats.blocked})`));
    if (r.lastWeek) ul.append(el('li', `Last week: ${r.lastWeek.comments} comments, ${r.lastWeek.blocked} blocked`));
    box.append(ul);
    for (const p of r.problems || []) box.append(el('p', `🔴 ${p}`));
    for (const w of r.warnings || []) box.append(el('p', `🟡 ${w}`, 'muted'));
    if (history.length > 1) box.append(el('small', `Last weeks: ${history.map((h) => ({ ok: '✅', warnings: '🟡', problems: '🔴' }[h.status] || '?')).join(' ')}`, 'muted'));
  };
  // Bot team (worker/bots.js): one line per bot with its last result
  // The hive: castes, then bots (key, name, job)
  const HIVE = [
    ['👑 Council', [['strategist', '🧠 Strategist', 'reads today\'s data and sets the focus every writer follows (daily)'], ['foreman', '🧑‍✈️ Foreman', 'makes sure every admin task is covered (daily)'], ['hookLab', '🪝 Hook Lab', 'scores hooks and updates the Absolute Hook Rule (weekly)'], ['promptCoach', '🧠 Prompt coach', 'suggests one Playbook improvement (weekly)'], ['consul', '🏛️ Council', 'the board decides this week\'s 3 moves (weekly)'], ['planner', '📈 Planner', '7-day social media + SEO plan with a feature spotlight (weekly)']]],
    ['🛡️ Guard squad: always securing and checking the site', [['mergeWatch', '🔭 Merge watcher', 'checks every new release as soon as it goes live: pages, files, scoreboards, accessibility; files problems on the Claude desk'], ['tester', '🧪 Tester', 'tests every live feature end to end (daily)'], ['medic', '🩹 Medic', 'reads what visitors\' phones repaired by themselves (broken saves, stale offline copies, stuck controls) and errors; repeating ones go on the Claude desk (every shift)'], ['optimiser', '⚡ Optimiser', 'weighs pages, scripts and images against phone budgets (daily)'], ['sentry', '🔐 Sentry', 'security headers'], ['sentinel', '🧿 Sentinel', 'scans pages for injected third-party code'], ['guard', '🛡️ Guard', 're-checks comments with the word filter'], ['sweeper', '🕵️ Sweeper', 'AI second opinion on new comments'], ['updater', '🆙 Updater', 'new versions + known security holes (weekly)']]],
    ['🔧 Workers', [['supportDesk', '🛟 Support desk', 'everything that needs you, as step-by-step cards; fixes what it can (every shift)'], ['connector', '🔌 Connection doctor', 'tests every social account daily, renews keys, warns only if a post is at risk'], ['promoter', '📅 Promoter', 'writes tomorrow\'s 5 promotion posts (2 singles + 3 evening carousels) and queues them at peak hours (daily)'], ['seasonPlanner', '📆 Season Planner', 'plans the next 26 weeks (focus, theme, 2 hook formulas, key dates), learns new formulas from the web weekly and dictates the Promoter\'s week'], ['notionReader', '📓 Notion Reader', 'reads your Notion page "Hive Learning" (and its sub-pages) daily and turns your notes into 🧠 Knowledge for every writer bot'], ['trendScout', '🔭 Trend Scout', 'studies the week\'s most-viewed metal Shorts on YouTube (free official API) and turns them into hook patterns for the Promoter (daily)'], ['learner', '🧠 Learner', 'scores every autopilot post from its real Instagram results and steers the next day\'s themes and hooks (daily)'], ['showrunner', '🎬 Showrunner', 'prepares tomorrow\'s Studio post when the Promoter is off (daily)'], ['growth', '🌱 Growth', 'scores the hive every day (posts out, failed, held, repaired; bots failing), keeps 30 days of history and sends any problem that repeats 3 days in a row to the Claude desk as a root-cause fix (daily)'], ['fixer', '🧯 Fixer', 'repairs broken posts (leftover notes, [placeholders], "Blank line", "link in bio") with the band\'s own captions before they go out; never moves a post\'s time (every shift + right before each post)'], ['courier', '📮 Courier', 'publishes due posts to every connected account, through Composio when connected (every wake-up)'], ['workerBee', '🐝 Worker bee', 'does the jobs in the hive queue (every shift)'], ['doctor', '🩺 Doctor', 'pages, storage and AI (daily)'], ['listener', '🎧 Listener', 'reads the fan survey every week: votes, what fans want more of, their ideas grouped'], ['improver', '💡 Improver', 'reviews one site feature a day and files one concrete improvement on the Claude desk'], ['curator', '🗞️ Curator', 'tidies the site every day: AI-looking text (dashes, stock phrases), duplicate or stale blog posts, crowded pages; files a tidy-up card on the Claude desk, never edits by itself'], ['janitor', '🧹 Janitor', 'cleans storage, watches the free 1 GB'], ['purifier', '🧽 Purifier', 'the weekly cleanse of expired data and leftovers'], ['backup', '💾 Backup keeper', 'weekly copy of the fan wall texts'], ['seoAuditor', '🗺️ SEO auditor', 'sitemap, titles, descriptions, social images'], ['herald', '📣 Herald', 'tells search engines about changed pages']]],
    ['🔎 Scouts', [['linkKeeper', '🔗 Link keeper', 'band profile links (weekly)'], ['scout', '🔎 Scout', 'new profiles with the band name (monthly)'], ['allies', '🤝 Allies scout', 'like-minded artists for collabs (weekly)']]],
    ['📣 Press desk', [['pressDesk', '📣 Press desk', '3 weekly pitches: radio, media, businesses']]],
    ['🎧 Listeners & 🎯 opportunities', [['playlistScout', '🎧 Playlist scout', 'listener playlists in our genres on Deezer (weekly)'], ['djScout', '🎚️ DJ scout', 'DJs and radio shows on Mixcloud (weekly)'], ['socialScout', '📡 Social scout', 'open calls for submissions on Bluesky (weekly)'], ['oppDesk', '🎯 Opportunity desk', 'up to 3 ready mails a day + one follow-up after 10 days (daily)'], ['contactFinder', '📇 Contact finder', 'published submission e-mails from outlets\' own pages (weekly)']]],
    ['🌸 Nurses', [['analyst', '📊 Analyst', 'fan wall engagement'], ['trainer', '🧠 Trainer', 'questions Mr. D.O.M. could not answer (weekly)'], ['examiner', '🎓 Examiner', 'tests Mr. D.O.M. in 3 languages (weekly)'], ['domLab', '🧪 Dom Lab', 'simulates Mr. D.O.M. daily, scores him, files improvements'], ['showWatcher', '🎟️ Show watcher', 'reminds you to promote upcoming shows'], ['anniversary', '🎂 Anniversary', 'release birthdays = post ideas']]],
  ];
  const BOTS = HIVE.flatMap(([, bots]) => bots);

  const showBots = (b) => {
    const box = $('bots');
    box.replaceChildren();
    if (!b?.results) { box.append(el('p', 'No bot run yet. Tap "Run check and bots now".', 'muted')); return; }
    box.append(el('small', `Last shift: ${new Date(b.date).toLocaleString()} · ${b.spent ?? 0} requests used. Shifts every 8 hours; each bot rests until its next turn. ✍️ Copywriter works when you tap "Captions".`, 'muted'));
    // Anything a bot flagged goes to the red banner at the top of the page
    const flagged = BOTS.filter(([k]) => b.results[k] && !b.results[k].ok);
    const alerts = $('alerts');
    alerts.replaceChildren();
    alerts.hidden = !flagged.length;
    const cards = b.results.supportDesk?.cards || [];
    if (cards.length) {
      // 🛟 Support desk: one card per situation, with the exact steps (links open in a new tab)
      alerts.hidden = false;
      alerts.append(el('b', `🛟 Support desk: ${cards.filter((c) => c.level === 'now').length} now · ${cards.filter((c) => c.level !== 'now').length} later`));
      for (const c of cards) {
        const card = el('div', null, 'bot');
        card.append(el('b', `${{ now: '🔴', soon: '🟡', info: '🔵' }[c.level] || '•'} ${c.title}`));
        for (const st of c.steps) {
          const line = el('span'); const parts = String(st).split(/(https:\/\/\S+)/);
          for (const part of parts) { if (/^https:\/\//.test(part)) { const a = el('a', part); a.href = part; a.target = '_blank'; a.rel = 'noopener'; line.append(a); } else line.append(document.createTextNode(part)); }
          card.append(line);
        }
        if (c.link === 'admin:keys-box') { if (/facebook|threads/i.test(c.title)) { const one = el('button', `🔗 Reconnect ${/threads/i.test(c.title) ? 'Threads' : 'Facebook + Instagram'}`); one.type = 'button'; one.addEventListener('click', () => connect(/threads/i.test(c.title) ? 'threads' : 'meta')); card.append(one); } const go = el('button', '🔑 Open the key box', 'ghost'); go.type = 'button'; go.addEventListener('click', () => { const k = document.getElementById('keys-box'); k.open = true; k.scrollIntoView({ behavior: 'smooth' }); }); card.append(go); }
        alerts.append(card);
      }
      alerts.append(el('small', 'Or tell Claude: "fix what support found".', 'muted'));
    } else if (flagged.length) {
      alerts.append(el('b', `⚠️ ${flagged.length} thing(s) need attention`));
      for (const [k, name] of flagged) alerts.append(el('span', `${name}: ${b.results[k].summary}`));
      alerts.append(el('small', 'Fix it yourself, or tell Claude: "fix what the bots found".', 'muted'));
    }
    for (const [caste, bots] of HIVE) {
      box.append(el('h3', caste, 'caste'));
      for (const [k, name, what] of bots) {
      const r = b.results[k];
      const row = el('div', null, 'bot');
      row.append(el('b', `${name} ${r ? (r.ok ? '✅' : '🟡') : '…'}`), el('small', what, 'muted'));
      if (r) {
        row.append(el('span', r.summary));
        if (r.plan) {
          const pre = el('pre', r.plan, 'caption'); row.append(pre);
          const copy = el('button', '📋 Copy plan', 'ghost'); copy.type = 'button';
          copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(r.plan); copy.textContent = '✓ Copied'; } catch { /* no clipboard */ } });
          row.append(copy);
        }
        for (const f of r.found || []) { const a = el('a', `${f.platform}: ${f.url}`); a.href = f.url; a.target = '_blank'; a.rel = 'noopener'; row.append(a); }
        const next = new Date(Date.parse(r.date) + (r.rest || 24) * 36e5);
        row.append(el('small', `${new Date(r.date).toLocaleString()} · next turn about ${next.toLocaleString()}${r.pausedUntil ? ' · ⏸️ paused' : ''}${(r.calm ?? 0) >= 3 ? ' · 😴 calm, resting longer' : ''}${r.ok === false && !r.pausedUntil ? ' · 🔁 re-checking sooner' : ''}`, 'muted'));
      }
      box.append(row);
      }
    }
  };
  const backupBtn = el('button', '💾 Download fan wall backup', 'ghost'); backupBtn.type = 'button';
  onTap(backupBtn, async () => {
    const d = await (await api('/api/wall/admin/backup', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    if (!d.backup) { alert('No backup yet: the Backup keeper makes one each week.'); return; }
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d.backup, null, 2)], { type: 'application/json' }));
    a.download = `bleedingdebts316-fanwall-${d.backup.date.slice(0, 10)}.json`; a.click();
  });
  $('bots').after(backupBtn);
  const loadReport = async () => {
    const d = await (await api('/api/wall/admin/report', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    showReport(d.report, d.history, d.stats);
    showBots(d.bots); showPress(d.bots); showTip(d.bots);
  };
  onTap($('run-check'), async () => {
    $('check-msg').textContent = 'Checking and running the bots… (up to a minute)';
    const r = await api('/api/wall/admin/report', { method: 'POST', body: JSON.stringify({ run: true }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { $('check-msg').textContent = ''; showReport(d.report); showBots(d.bots); showPress(d.bots); } else $('check-msg').textContent = d.error || 'Could not run the check.';
  });

  // ---------- 🕊️ Holy Ghost: cyber-security library (static, built from .claude/shield/cyber-resources.json) ----------
  let cyber = null;
  // the hive's wake-ups (UTC hours + minute), sent by the worker with the Studio list (task WHEN)
  let studioWake = null;
  const nextWake = (ms) => {
    if (!studioWake) return null;
    const d = new Date(ms);
    for (let day = 0; day < 2; day++) for (const h of studioWake.hours) {
      const run = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + day, h, studioWake.minute);
      if (run >= ms) return run;
    }
    return null;
  };
  const showRealWhen = () => {
    const out = $('st-when-real'), v = $('st-when').value;
    const run = v ? nextWake(Math.max(new Date(v).getTime(), Date.now())) : null;
    const others = ['st-ig', 'st-bs', 'st-th', 'st-tg', 'st-dc', 'st-x'].some((id) => $(id)?.checked);
    const fbExact = $('st-fb').checked && !/^video\//.test($('st-file')?.files?.[0]?.type || '');
    const at = run ? `${new Date(run).toLocaleString()} (the hive's next wake-up; one post per wake-up, so an earlier post can push it back)` : '';
    out.textContent = !run ? '' : fbExact && !others ? '🕒 Facebook is scheduled for the exact time when its key allows it (otherwise the next wake-up).' : fbExact ? `🕒 Facebook: the exact time when its key allows it. The other platforms go out at ${at}.` : `🕒 Goes out at ${at}.`;
  };
  const showCyber = () => {
    const list = $('cy-list'); list.replaceChildren();
    if (!cyber) return;
    const dom = $('cy-domain').value, q = $('cy-q').value.trim().toLowerCase();
    const hits = cyber.items.filter((i) => (!dom || i.domain === dom) && (!q || `${i.title} ${i.domain} ${i.section || ''}`.toLowerCase().includes(q)));
    for (const i of hits.slice(0, 120)) {
      const li = el('li'); const a = el('a', i.title); a.href = i.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      li.append(a, el('span', ` · ${i.domain}${i.section ? ` › ${i.section}` : ''}`, 'muted')); list.append(li);
    }
    $('cy-count').textContent = `${hits.length} of ${cyber.items.length} free resources${hits.length > 120 ? ' (first 120 shown; narrow the search)' : ''}`;
  };
  const loadCyber = async () => {
    try {
      const r = await fetch('/admin/data/cyber-resources.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      cyber = await r.json();
      for (const d of cyber.domains) { const o = el('option', d); o.value = d; $('cy-domain').append(o); }
      showCyber();
    } catch (err) { $('cy-count').textContent = `Could not load the library (${err.message}).`; }
  };
  $('cy-domain').addEventListener('change', showCyber);
  $('cy-q').addEventListener('input', showCyber);

  // ---------- to-do ----------
  const loadTodo = async () => {
    const d = await (await api('/api/wall/admin/todo', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    $('todo-kofi').checked = !!d.todo?.kofi;
  };
  $('todo-kofi').addEventListener('change', () => send('/api/wall/admin/todo', { method: 'POST', body: JSON.stringify({ key: 'kofi', done: $('todo-kofi').checked }) }));

  // ---------- next launch ----------
  const loadLaunch = async () => {
    const { launch } = await (await fetch('/api/launch')).json().catch(() => ({}));
    if (!launch) return;
    $('l-title').value = launch.title; $('l-kind').value = launch.kind; $('l-url').value = launch.url || '';
    const d = new Date(launch.date); $('l-date').value = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  };
  onTap($('l-save'), async () => {
    if (!$('l-title').value.trim() || !$('l-date').value) { $('l-msg').textContent = 'Give the launch a title and a date first.'; return; }
    $('l-msg').textContent = 'Saving…';
    const date = $('l-date').value ? new Date($('l-date').value).toISOString() : '';
    const r = await api('/api/fans/admin/launch', { method: 'POST', body: JSON.stringify({ title: $('l-title').value, date, kind: $('l-kind').value, url: $('l-url').value }) });
    const d = await r.json().catch(() => ({}));
    $('l-msg').textContent = r.ok ? 'Saved ✅ The countdown is on the home page.' : d.error || 'Could not save.';
  });
  onTap($('l-clear'), async () => { const r = await api('/api/fans/admin/launch', { method: 'POST', body: JSON.stringify({ clear: true }) }); await r.json().catch(() => ({})); $('l-msg').textContent = r.ok ? 'Removed.' : 'Could not remove.'; });

  // ---------- 🎟️ Patreon supporters vault ----------
  const vaultLines = (items) => (items || []).map((it) => [it.title, it.url, it.note].filter(Boolean).join(' | ')).join('\n');
  const loadVault = async () => {
    const d = await (await api('/api/fans/admin/vault', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    $('pv-code').value = d.code || ''; $('pv-items').value = vaultLines(d.items);
  };
  onTap($('pv-save'), async () => {
    const code = $('pv-code').value.replace(/\s+/g, '');
    if (code && code.length < 4) { $('pv-msg').textContent = 'Use a code of at least 4 characters (or leave it empty to hide the vault).'; return; }
    const items = $('pv-items').value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([title, url, note]) => ({ title, url, note: note || '' }));
    const r = await api('/api/fans/admin/vault', { method: 'POST', body: JSON.stringify({ code: $('pv-code').value, items }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) $('pv-items').value = vaultLines(d.items);
    $('pv-msg').textContent = r.ok ? (d.code && d.items?.length ? `Saved ✅ ${d.items.length} link(s) behind the code.` : 'Saved. The vault stays hidden until it has a code and at least one link.') : d.error || 'Could not save.';
  });

  // ---------- Hall of Founders: every supporter + the thank-you the bot wrote for you to send ----------
  const loadFounders = async () => {
    const d = await (await api('/api/fans/admin/founders', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const box = $('founders');
    box.replaceChildren();
    if (!d.kofiReady) box.append(el('p', 'Ko-fi is not connected yet: see the To do box.', 'muted'));
    if (!d.founders?.length) { box.append(el('p', 'No founders yet. When someone supports you on Ko-fi, they appear here with a thank-you ready to send.', 'muted')); return; }
    for (const f of d.founders) {
      const row = el('div', null, 'bot');
      row.append(el('b', `${f.sent ? '✅' : '✉️'} ${f.name || '(private supporter)'} ${f.amount ? `· ${f.amount} ${f.currency}` : ''}`), el('small', `${new Date(f.date).toLocaleString()} · ${f.public ? 'in the Hall of Founders' : 'private'}`, 'muted'));
      if (f.message) row.append(el('span', `“${f.message}”`));
      const pre = el('pre', f.thanks || '', 'caption'); row.append(pre);
      const actions = el('div', null, 'row');
      const copy = el('button', '📋 Copy thank-you', 'ghost'); copy.type = 'button';
      copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(f.thanks || ''); copy.textContent = '✓ Copied: send it on Ko-fi'; } catch { /* no clipboard */ } });
      const sent = el('button', f.sent ? 'Mark as not sent' : 'Mark as sent', 'ghost'); sent.type = 'button';
      onTap(sent, async () => { await send('/api/fans/admin/founders/sent', { method: 'POST', body: JSON.stringify({ id: f.id, sent: !f.sent }) }); loadFounders(); });
      const del = el('button', 'Remove', 'ghost'); del.type = 'button';
      onTap(del, async () => { if (confirm('Remove this founder?')) { await send('/api/fans/admin/founders/remove', { method: 'POST', body: JSON.stringify({ id: f.id }) }); loadFounders(); } });
      actions.append(copy, sent, del); row.append(actions);
      box.append(row);
    }
  };
  // 📊 Accountant export: a plain CSV (opens in Excel / Google Sheets)
  onTap($('f-export'), async () => {
    const d = await (await api('/api/fans/admin/founders', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const rows = [['date', 'amount', 'currency', 'type', 'ko-fi transaction', 'name (public supporters only)']]
      .concat((d.founders || []).map((f) => [f.date.slice(0, 10), f.amount, f.currency, f.type, f.txn, f.public ? f.name : '']));
    const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `bleedingdebts316-donations-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  });
  onTap($('f-add'), async () => {
    if (!$('f-name').value.trim()) { $('f-out').textContent = 'Write the supporter\'s name first.'; return; }
    $('f-out').textContent = 'Adding… (the bot is writing the thank-you)';
    const r = await api('/api/fans/admin/founders/add', { method: 'POST', body: JSON.stringify({ name: $('f-name').value, message: $('f-msg').value, public: $('f-public').checked }) });
    const d = await r.json().catch(() => ({}));
    $('f-out').textContent = r.ok ? 'Added ✅' : d.error || 'Could not add.';
    if (r.ok) { $('f-name').value = ''; $('f-msg').value = ''; loadFounders(); }
  });

  // the section menu (categories, folding cards, keyword search) lives in menu.js

  // ---------- 📅 Autopilot posting (Promoter + Composio) ----------
  const PLAT = { instagram: 'Instagram', facebook: 'Facebook', threads: 'Threads', x: 'X', tiktok: 'TikTok', youtube: 'YouTube Shorts', linkedin: 'LinkedIn', pinterest: 'Pinterest' };
  const loadPromo = async (body = {}) => {
    $('promo-conn').textContent = 'Checking…';
    const d = await (await api('/api/fans/admin/promo', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    const c = d.composio || {};
    $('promo-on').checked = d.on !== false;
    // 🧪 trial reels: off unless the band switches them on (the response carries the saved choice)
    const igc = d.ig || {};
    $('promo-trial').checked = igc.trialReels === true;
    $('promo-trial-how').value = igc.trialStrategy === 'SS_PERFORMANCE' ? 'SS_PERFORMANCE' : 'MANUAL';
    $('promo-trial-how').disabled = igc.trialReels !== true;
    $('promo-ig-note').textContent = `${igc.trialBlock && Date.parse(igc.trialBlock.until) > Date.now() ? `⏸️ Trial reels paused until ${String(igc.trialBlock.until).slice(0, 10)}: ${igc.trialBlock.reason}. ` : ''}${igc.canComment ? '💬 First comments: on.' : '💬 First comment needs the comments permission (reconnect after approval).'}`;
    const lr = d.learn; const bestM = Object.entries(lr?.methods || {}).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].avg - a[1].avg)[0];
    const learnTxt = lr?.posts ? ` · 🧠 learned from ${lr.posts} post(s); best hooks: ${(lr.bestHooks || []).slice(0, 2).join(' | ')}${bestM ? ` · 🧪 best method so far: ${bestM[0]} (${bestM[1].avg})` : ''}` : '';
    const trTxt = (d.trends || []).length ? ` · 🔭 trending patterns: ${d.trends.slice(0, 3).map((t) => t.p).join(' | ')}` : '';
    $('promo-conn').textContent = !c.key ? '⚪ No Composio key yet: paste it in 🔑 Connections and keys (top of the page): choose Composio and paste your key (ck_… from Composio Connect → Settings → Sessions & API Key, or an ak_… project key).'
      : c.error ? `🟠 Composio: ${c.error}` : `✅ ${c.route || 'Composio'} · last Promoter run: ${d.last?.summary || 'not yet'} · Courier: ${d.courier?.summary || 'not yet'}${learnTxt}${trTxt}`;
    const ul = $('promo-plat'); ul.replaceChildren();
    // 🔁 the one-click hub: every network connected in Metricool gets every post (connect more there, one click each)
    if (c.hub) {
      const li = el('li', `🔁 Cross-posting through Metricool: ${(c.hub.networks || []).map((n) => `✅ ${PLAT[n] || n}`).join(' · ') || 'no extra networks yet'} `);
      const a = el('a', 'Connect more with one click in Metricool (X, Threads, LinkedIn, YouTube, TikTok…) →'); a.href = c.hub.connect; a.target = '_blank'; a.rel = 'noopener'; li.append(a); ul.append(li);
    }
    for (const p of c.platforms || []) {
      const li = el('li', `${p.connected ? '✅' : '⚪'} ${PLAT[p.platform] || p.platform} `);
      if (!p.connected) { const a = el('a', 'Connect once in Composio →'); a.href = p.connect; a.target = '_blank'; a.rel = 'noopener'; li.append(a); }
      ul.append(li);
    }
    for (const l of c.later || []) ul.append(el('li', `⏳ ${PLAT[l.platform] || l.platform}: ${l.note}`));
    const wl = $('promo-weeks'); wl.replaceChildren();
    for (const w of d.season || []) wl.append(el('li', `${w.week}: ${w.focus} · hooks: ${(w.formulas || []).map((f) => f.name).join(' + ')}`));
    if (!(d.season || []).length) wl.append(el('li', 'The 📆 Season Planner writes the plan at its next weekly run.'));
    const box = $('promo-list'); box.replaceChildren();
    if (!(d.next || []).length) box.append(el('p', 'No autopilot posts queued yet: the Promoter writes tomorrow\'s posts at the next wake-up once an account is connected.', 'small muted'));
    for (const it of d.next || []) {
      const row = el('div', null, 'bot');
      row.append(el('b', `⏳ ${new Date(it.when).toLocaleString()} · ${it.kind === 'carousel' ? `carousel (${it.media?.urls?.length || 0} slides)` : 'post'} · ${it.theme || ''}`), el('small', it.platforms.map((p) => PLAT[p] || p).join(' · '), 'muted'), el('span', it.text.slice(0, 220)));
      if (it.media?.type === 'image') { const im = el('img'); im.src = it.media.url; im.alt = ''; im.className = 'promo-thumb'; row.append(im); }
      const del = el('button', 'Remove this post', 'ghost'); del.type = 'button'; onTap(del, () => loadPromo({ remove: it.id }));
      row.append(del); box.append(row);
    }
    return d;
  };
  onTap($('promo-load'), () => loadPromo());
  $('promo-on').addEventListener('change', () => loadPromo({ on: $('promo-on').checked }));
  $('promo-trial').addEventListener('change', () => loadPromo({ trialReels: $('promo-trial').checked, trialStrategy: $('promo-trial-how').value }));
  $('promo-trial-how').addEventListener('change', () => loadPromo({ trialStrategy: $('promo-trial-how').value }));

  // ---------- ✝️ Cross 316 Studio ----------
  onTap($('st-check'), async () => {
    $('st-conn').textContent = 'Checking…';
    const d = await (await api('/api/fans/admin/meta', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const m = d.meta || {}, b = d.bluesky || {}, th = d.threads || {}, tgm = d.telegram || {}, dc = d.discord || {};
    $('st-conn').textContent = [
      m.readOnly ? `🟠 Facebook/Instagram: ${m.error}` : m.connected ? `✅ Facebook “${m.pageName}”${m.igUser ? ` + Instagram @${m.igUser}` : ' (⚠️ no Instagram linked to the Page)'}` : `⚪ Facebook/Instagram: ${m.error || 'not connected'}`,
      b.connected ? `✅ Bluesky @${b.handle}` : `⚪ Bluesky: ${b.error || 'not connected'}`,
      th.connected ? `✅ Threads @${th.username}` : `⚪ Threads: ${th.error || 'not connected'}`,
      tgm.connected ? `✅ Telegram “${tgm.channel}”` : `⚪ Telegram: ${tgm.error || 'not connected'}`,
      dc.connected ? `✅ Discord (${dc.name})` : `⚪ Discord: ${dc.error || 'not connected'}`,
    ].join('  ·  ');
  });
  const fillMedia = (posts) => {
    const sel = $('st-media');
    const keep = sel.value;
    sel.replaceChildren(el('option', 'No media (Facebook text post)'));
    sel.firstChild.value = '';
    for (const p of posts || []) {
      const m = p.video ? { url: location.origin + p.video.src, type: 'video' } : p.image ? { url: location.origin + p.image, type: 'image' } : null;
      if (!m) continue;
      const o = el('option', `${m.type === 'video' ? '🎬' : '📷'} ${(p.title || p.text || 'post').slice(0, 50)}`); o.value = JSON.stringify(m); sel.append(o);
    }
    sel.value = keep;
  };
  onTap($('st-now'), () => { $('st-now-msg').textContent = 'Posting…'; return loadStudio({ publishNow: true }); });
  const loadStudio = async (body = {}) => {
    const d = await (await api('/api/fans/admin/studio', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    $('st-auto').checked = !!d.autopilot;
    const bar = $('st-barrier'); bar.replaceChildren();
    for (const [p, v] of Object.entries(d.barrier ?? {})) {
      const row = el('p', `🚧 Barrier closed for ${p}: ${v.reason}. Nothing posts there until the fix is live (reopens by itself after the next release). `, 'warn');
      const re = el('button', `Reopen ${p}`, 'ghost'); re.type = 'button'; onTap(re, () => loadStudio({ reopen: p })); row.append(re); bar.append(row);
    }
    if (d.courier) $('st-now-msg').textContent = `${d.courier.ok ? '✅' : '⚠️'} ${d.courier.summary}`;
    // 🔌 Connection health (the daily read-only check): red Reconnect ~10 days before a key expires or when it broke
    const hb = $('st-health'); hb.replaceChildren();
    const rep0 = d.health?.report ?? {};
    for (const [p, v] of Object.entries(rep0)) {
      const bad = !v.ok || v.reconnect;
      const row = el('p', v.ok ? (v.reconnect ? `⏳ ${p}: the key expires in ${v.daysLeft} day(s) (${String(v.expires).slice(0, 10)})` : `✅ ${p}${v.who ? ` (${v.who})` : ''}${v.expires ? ` · key valid until ${String(v.expires).slice(0, 10)}` : ''}`) : `❌ ${p}: ${v.error || 'not connected'}`, bad ? 'warn' : 'small muted');
      if (bad) {
        const b = el('button', `Reconnect ${p}`); b.type = 'button';
        b.addEventListener('click', () => (/facebook|instagram/.test(p) ? connect('meta') : p === 'threads' ? connect('threads') : (() => { const k = document.getElementById('keys-box'); k.open = true; k.scrollIntoView({ behavior: 'smooth' }); })()));
        row.append(' ', b);
      }
      hb.append(row);
    }
    if (d.threadsRefresh?.ok === false) hb.append(el('p', `⚠️ Threads key renewal failed (${d.threadsRefresh.error}); the hive retries daily.`, 'warn'));
    if (d.health?.date) hb.append(el('small', `Checked ${new Date(d.health.date).toLocaleString()}. Not in Instagram's official API (the hive never pretends): ${(d.igNotInApi ?? []).join(' · ')}`, 'muted'));
    const box = $('st-list');
    box.replaceChildren();
    if (d.wake) { studioWake = d.wake; showRealWhen(); }
    const byId = new Map((d.list || []).map((x) => [x.id, x]));
    for (const it of (d.list || []).slice().reverse()) {
      const row = el('div', null, 'bot');
      const st = it.platforms.map((p) => `${{ facebook: 'FB', instagram: 'IG', bluesky: 'Bluesky', threads: 'Threads', telegram: 'Telegram', discord: 'Discord', x: 'X' }[p] || p} ${it.results?.[p]?.ok ? (it.results[p].scheduled ? '🗓️ scheduled' : '✅ posted') : it.results?.[p]?.error ? `❌ ${it.results[p].error}` : '⏳ waiting'}`).join(' · ');
      row.append(el('b', `${{ queued: '⏳', published: '✅', failed: '❌', proposed: '💡 Proposal by the hive ·', held: '✋ Held by the editor ·', skipped: '⏭️' }[it.status] || ''} ${new Date(it.when).toLocaleString()}`), el('small', st, 'muted'), el('span', it.text.slice(0, 140)));
      // 🕒 the Courier's real pick (task WHEN): when it really goes out, what pushes it back, or why it never will
      const realAt = it.postsAt || it.ifApproved;
      if (realAt && Math.abs(Date.parse(realAt) - Date.parse(it.when)) >= 60e3) row.append(el('small', `🕒 ${it.ifApproved ? 'If approved now, goes out' : 'Really goes out'} at ${new Date(realAt).toLocaleString()} (the hive posts at its wake-ups, one post each)`, 'muted'));
      const name = (id) => { const o = byId.get(id); return o ? `"${(o.text || '').split('\n')[0].slice(0, 40)}"` : id; };
      if (it.pushedBy?.length) row.append(el('small', `⚠️ Pushed back: ${it.pushedBy.map(name).join(', ')} takes the wake-up this post was due at. Move one of them to another wake-up.`, 'warn'));
      if (it.willSkip) row.append(el('small', `⚠️ Will not go out: ${it.willSkip}. Pick a new time or remove it.`, 'warn'));
      if (it.media?.type === 'image') { const im = el('img'); im.src = it.media.url; im.alt = ''; im.style.maxWidth = '9rem'; row.append(im); }
      if (it.status === 'waiting') row.append(el('small', `Below the quality bar: ${it.waiting?.why ?? ''}. Improve the text below and approve, or remove it.`, 'warn'));
      if (it.status === 'held') row.append(el('small', `Why: ${(it.held?.issues ?? []).join(' · ')}. Fix the text below and approve, or remove it.`, 'warn'));
      if (it.partial) row.append(el('small', `⚠️ Partly posted: ${(it.exhausted ?? []).join(', ') || 'some platforms'} used all their tries and did not go out (the rest did).`, 'warn'));
      // 📸 Instagram features the hive chose (and what each platform used or dropped)
      const ig = it.ig ?? {};
      const fcRes = it.results?.instagram?.firstComment;
      const chips = [ig.trial ? `🧪 Trial reel (${ig.trial.graduation_strategy === 'MANUAL' ? 'you graduate it' : 'graduates if it performs'})` : null, ig.alt?.length ? `🦯 Alt text ×${ig.alt.length}` : null, ig.firstComment ? (fcRes?.skipped || (!fcRes && d.health?.report?.facebook && d.health.report.facebook.canComment !== true) ? '💬 First comment needs the comments permission (reconnect after approval)' : '💬 First comment') : null, ig.collaborators?.length ? `🤝 ${ig.collaborators.map((u) => `@${u}`).join(', ')}` : null, ig.cover ? '🖼️ Reel cover' : null, ig.story ? '📲 Story' : null].filter(Boolean);
      if (chips.length) row.append(el('small', chips.join(' · '), 'muted'));
      const feats = Object.entries(it.results ?? {}).filter(([, v]) => v?.features?.dropped?.length).map(([p, v]) => `${p}: ${v.features.dropped.join(', ')}`);
      if (feats.length) row.append(el('small', `Not available there: ${feats.join(' · ')}`, 'muted'));
      if (it.platforms.includes('instagram') && !it.results?.instagram?.ok && ['queued', 'held', 'proposed', 'waiting'].includes(it.status)) {
        const ed = el('details'); ed.append(el('summary', '📸 Instagram features'));
        const isVid = it.media?.type === 'video' || !!it.media?.drive;
        const tr = el('label', null, 'row'); const tc = el('input'); tc.type = 'checkbox'; tc.checked = !!ig.trial; tc.disabled = !isVid; tr.append(tc, el('span', isVid ? ' Trial reel (test with non-followers)' : ' Trial reel (reels only)'));
        const sg = el('select'); for (const [v, l] of [['MANUAL', 'I graduate it myself in the app'], ['SS_PERFORMANCE', 'Instagram graduates it if it performs']]) { const o = el('option', l); o.value = v; sg.append(o); } sg.value = ig.trial?.graduation_strategy || 'MANUAL'; sg.setAttribute('aria-label', 'How the trial reel graduates');
        const al = el('textarea'); al.rows = 3; al.value = (ig.alt ?? []).join('\n'); al.setAttribute('aria-label', 'Alt text, one line per photo or slide'); al.placeholder = 'Alt text: one line per photo/slide';
        const fc = el('textarea'); fc.rows = 2; fc.value = ig.firstComment || ''; fc.setAttribute('aria-label', 'First comment'); fc.placeholder = 'First comment (call to action + hashtags)';
        const co = el('input'); co.type = 'text'; co.value = (ig.collaborators ?? []).join(', '); co.setAttribute('aria-label', 'Collaborators (up to 3 Instagram usernames)'); co.placeholder = 'Collaborators: up to 3 usernames (only accounts that agreed)';
        const save = el('button', '💾 Save Instagram features', 'ghost'); save.type = 'button';
        onTap(save, () => loadStudio({ features: { id: it.id, trial: tc.checked, strategy: sg.value, alt: al.value.split('\n'), firstComment: fc.value, collaborators: co.value } }));
        ed.append(tr, sg, al, fc, co, save); row.append(ed);
      }
      if (['proposed', 'held', 'waiting'].includes(it.status)) {
        const ta = el('textarea'); ta.value = it.text; ta.rows = 5; row.append(ta);
        const ok = el('button', it.status === 'held' || it.status === 'waiting' ? '✅ Checked: approve and post' : '✅ Approve and schedule', ''); ok.type = 'button'; onTap(ok, () => loadStudio({ approve: it.id, text: ta.value }));
        row.append(ok);
      }
      // 𝕏 / Threads share buttons: open the app with the caption filled in (free, no API): the band taps Post
      if (it.status !== 'held' && it.status !== 'waiting' && it.text) {
        const link = 'bleedingdebts316.com';
        let xt = String(it.captions?.x || it.text).trim().replace(/\n{2,}/g, '\n').replace(/link in bio/gi, link);
        if (!xt.includes(link)) xt = `${xt}\n${link}`;
        if (xt.length > 280) xt = `${xt.slice(0, 280 - link.length - 2).trim()}…\n${link}`;
        const th = String(it.captions?.threads || it.text).trim().replace(/link in bio/gi, link).slice(0, 480);
        const share = el('p', '', 'small');
        const ax = el('a', '𝕏 Post on X'); ax.href = `https://x.com/intent/post?text=${encodeURIComponent(xt)}`; ax.target = '_blank'; ax.rel = 'noopener';
        const at = el('a', ' · Post on Threads'); at.href = `https://www.threads.net/intent/post?text=${encodeURIComponent(th)}`; at.target = '_blank'; at.rel = 'noopener';
        share.append(ax, at); row.append(share);
      }
      const del = el('button', ['proposed', 'held', 'waiting'].includes(it.status) ? 'Delete' : 'Remove from the queue', 'ghost'); del.type = 'button'; onTap(del, () => loadStudio({ remove: it.id }));
      row.append(del); box.append(row);
    }
    return d;
  };
  $('st-auto').addEventListener('change', async () => { await loadStudio({ autopilot: $('st-auto').checked }); $('st-msg').textContent = $('st-auto').checked ? '🎬 Autopilot ON: the hive schedules 1 post a day.' : 'Autopilot OFF: daily posts wait for your approval.'; });
  // 📤 Upload from the phone: photos become a 1440 px JPEG (Instagram-ready), MP4 videos go as they are (max 24 MB)
  for (const id of ['st-when', 'st-fb', 'st-ig', 'st-bs', 'st-th', 'st-tg', 'st-dc', 'st-x', 'st-file']) $(id)?.addEventListener(id === 'st-when' ? 'input' : 'change', showRealWhen);
  $('st-file').addEventListener('change', async () => {
    const f = $('st-file').files[0];
    if (!f) return;
    let blob = f, type = f.type;
    if (f.type.startsWith('image/')) {
      $('st-up').textContent = 'Preparing the photo…';
      const bmp = await createImageBitmap(f);
      const s = Math.min(1, 1440 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)); type = 'image/jpeg';
    } else if (f.type !== 'video/mp4') { $('st-up').textContent = 'Use a photo or an MP4 video (tip: the video editor below saves MP4).'; return; }
    if (blob.size > 24 * 1024 * 1024) { $('st-up').textContent = 'Too large (max 24 MB).'; return; }
    $('st-up').textContent = `Uploading ${(blob.size / 1048576).toFixed(1)} MB…`;
    const r = await fetch('/api/fans/admin/studio-media', { method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': type }, body: blob });
    const d = await r.json().catch(() => ({}));
    if (r.ok) { $('st-url').value = d.url; $('st-up').textContent = `✅ Uploaded (${d.type}). It will be used for this post.`; } else $('st-up').textContent = d.error || 'Upload failed.';
  });
  $('st-cap').addEventListener('click', () => caption($('st-text').value.trim(), 'video / reel', $('caption-out'), $('st-cap')));
  onTap($('st-add'), async () => {
    let media = null;
    if ($('st-url').value.trim()) media = { url: $('st-url').value.trim(), type: /\.(mp4|mov|m4v)(\?|$)/i.test($('st-url').value) || ($('st-file').files[0]?.type === 'video/mp4' && $('st-url').value.includes('/api/studio-media/')) ? 'video' : 'image' };
    else if ($('st-media').value) media = JSON.parse($('st-media').value);
    const platforms = [$('st-fb').checked && 'facebook', $('st-ig').checked && 'instagram', $('st-bs').checked && 'bluesky', $('st-th').checked && 'threads', $('st-tg').checked && 'telegram', $('st-dc').checked && 'discord', $('st-x').checked && 'x'].filter(Boolean);
    const when = $('st-when').value ? new Date($('st-when').value).toISOString() : '';
    if (!platforms.length || !$('st-text').value.trim() || !when) { $('st-msg').textContent = 'Choose at least one platform, write the text and pick a time first.'; return; }
    if (platforms.includes('instagram') && !media) { $('st-msg').textContent = 'Instagram needs a photo or a video: upload one or pick a fan-wall post.'; return; }
    $('st-msg').textContent = 'Scheduling…';
    const r = await api('/api/fans/admin/studio', { method: 'POST', body: JSON.stringify({ add: { text: $('st-text').value, media, platforms, when, allowRepeat: $('st-repeat').checked, autoTargets: $('st-fit').checked, noAuto: ['facebook', 'instagram', 'bluesky', 'threads', 'telegram', 'discord', 'x'].filter((p) => !platforms.includes(p)) } }) });
    const d = await r.json().catch(() => ({}));
    $('st-msg').textContent = r.ok ? 'Scheduled ✅' : d.error || 'Could not schedule.';
    if (r.ok) { $('st-text').value = ''; $('st-url').value = ''; $('st-file').value = ''; $('st-up').textContent = ''; loadStudio(); }
  });

  // ---------- 📣 press desk + 🧰 profile kit ----------
  const showPress = (b) => {
    const r = b?.results?.pressDesk;
    const box = $('press');
    if (!r?.pitches) return;
    box.replaceChildren(el('small', `Written ${new Date(r.date).toLocaleString()}`, 'muted'));
    for (const [k, label] of [['radio', '📻 Radio'], ['media', '📰 Media / blogs / podcasts'], ['business', '💼 Businesses that use music']]) {
      if (!r.pitches[k]) continue;
      const pre = el('pre', r.pitches[k], 'caption');
      box.append(el('b', label), pre, copyBtn(() => r.pitches[k], '📋 Copy pitch'));
    }
  };
  const PLATFORMS = [
    ['bluesky', 'Bluesky', 'https://bsky.app'], ['reddit', 'Reddit (join r/ChristianMetal, r/MetalMemes: give before you post)', 'https://www.reddit.com/register/'],
    ['lastfm', 'Last.fm', 'https://www.last.fm/join'], ['musicbrainz', 'MusicBrainz (band data used by many apps)', 'https://musicbrainz.org/register'],
    ['discogs', 'Discogs', 'https://www.discogs.com/users/create'], ['bandsintown', 'Bandsintown for Artists', 'https://artists.bandsintown.com'],
    ['songkick', 'Songkick Tourbox', 'https://tourbox.songkick.com'], ['audiomack', 'Audiomack', 'https://audiomack.com'],
    ['genius', 'Genius (lyrics, when you publish them)', 'https://genius.com'], ['youtubemusic', 'YouTube Music (official artist channel)', 'https://artists.youtube.com'],
    ['twitch', 'Twitch (studio streams)', 'https://www.twitch.tv/signup'], ['wikidata', 'Wikidata (after press coverage)', 'https://www.wikidata.org'],
  ];
  const loadKit = async () => {
    const d = await (await api('/api/wall/admin/todo', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    const done = d.todo || {};
    $('kit-list').replaceChildren(...PLATFORMS.map(([k, name, url]) => {
      const li = el('li'); const lab = el('label', null, 'row'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!done[`p${k}`];
      cb.addEventListener('change', () => send('/api/wall/admin/todo', { method: 'POST', body: JSON.stringify({ key: `p${k}`, done: cb.checked }) }));
      const a = el('a', name); a.href = url; a.target = '_blank'; a.rel = 'noopener';
      lab.append(cb, a); li.append(lab); return li;
    }));
  };
  $('kit-copy-short').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('kit-short').textContent); $('kit-copy-short').textContent = '✓ Copied'; } catch { /* */ } });
  $('kit-copy-long').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('kit-long').textContent); $('kit-copy-long').textContent = '✓ Copied'; } catch { /* */ } });

  // ---------- 🔑 keys box ----------
  const KEY_EXTRA = { bsky: 'Bluesky handle (only if it changed), e.g. bleedingdebts316.bsky.social', telegram: 'Channel, e.g. @bleedingdebts316', groq: 'Model (optional, leave empty for the default)', gemini: 'Model (optional, leave empty for the default)', openrouter: 'Model (optional, leave empty for the default)', deepseek: 'Model (optional, leave empty for the default)', grok: 'Model (optional, leave empty for the default)' };
  const keysShow = (d) => {
    const names = { meta: 'Facebook/Instagram', threads: 'Threads', bsky: 'Bluesky', telegram: 'Telegram', discord: 'Discord' };
    $('key-have').textContent = Object.entries(d.have || {}).filter(([k]) => names[k]).map(([k, v]) => `${names[k]}: ${v}`).join(' · ');
    if (d.redirects) $('key-redirects').textContent = `For 🔗 Connect, the Meta app needs these redirect addresses: Facebook Login → ${d.redirects.meta} · Threads → ${d.redirects.threads}`;
  };
  const keysCall = async (body = {}) => { const r = await api('/api/fans/admin/keys', { method: 'POST', body: JSON.stringify(body) }); return r.json().catch(() => ({})); };
  $('key-plat').addEventListener('change', () => { const x = KEY_EXTRA[$('key-plat').value]; $('key-extra').hidden = $('key-extra-l').hidden = !x; $('key-extra-l').textContent = x || ''; });
  onTap($('key-save'), async () => {
    if (!$('key-val').value.trim()) { $('key-msg').textContent = '❌ Paste a key first.'; $('key-val').focus(); return; }
    $('key-msg').textContent = 'Testing…';
    const d = await keysCall({ platform: $('key-plat').value, value: $('key-val').value, extra: $('key-extra').value });
    $('key-val').value = '';
    $('key-msg').textContent = d.status || `❌ ${d.error || 'Could not save'}`; keysShow(d);
  });
  document.getElementById('keys-box').addEventListener('toggle', async (ev) => { if (ev.target.open) keysShow(await keysCall()); });

  // ---------- 🧠 AI switchboard ----------
  const aiShow = async () => {
    const box = $('ai-list'); box.textContent = 'Loading…';
    try {
      const d = await (await api('/api/fans/admin/ai-status', { method: 'POST', body: '{}' })).json();
      box.replaceChildren();
      for (const p of d.providers || []) {
        const row = document.createElement('div');
        const state = !p.connected ? 'not added' : p.resting ? `resting until ${new Date(p.resting).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}` : p.id === d.active ? 'ACTIVE now' : p.percent >= 100 ? 'limit reached today' : 'ready';
        row.textContent = `${p.id === d.active ? '▶' : p.connected ? '•' : '○'} ${p.name}: ${state}${p.connected ? ` · ${p.percent}% of today's allowance (${p.used}/${p.budget} ${p.unit}) · ${p.calls} calls${p.fails ? `, ${p.fails} failed` : ''}` : ''}`;
        box.append(row);
      }
      if (!(d.providers || []).some((p) => p.connected && p.id !== 'cf')) { const w = document.createElement('div'); w.textContent = '⚠️ No backup AI added yet: when the first one reaches its limit, the bots fall back to their fixed texts until tomorrow.'; box.append(w); }
    } catch { box.textContent = 'Could not load.'; }
  };
  document.getElementById('ai-box').addEventListener('toggle', (ev) => { if (ev.target.open) aiShow(); });
  let aiHist = [];
  onTap($('ai-go'), async () => {
    const q = $('ai-q').value.trim(); if (!q) { $('ai-by').textContent = 'Write what you need first.'; $('ai-q').focus(); return; }
    $('ai-by').textContent = 'Thinking…';
    try {
      const r = await api('/api/fans/admin/ai-ask', { method: 'POST', body: JSON.stringify({ prompt: q, history: aiHist }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.text) { $('ai-by').textContent = `❌ ${d.error || 'No answer'}`; }
      else { $('ai-a').textContent = d.text; $('ai-by').textContent = `Answered by: ${d.provider}`; aiHist = [...aiHist, { role: 'user', content: q }, { role: 'assistant', content: d.text }].slice(-6); $('ai-q').value = ''; }
    } catch { $('ai-by').textContent = '❌ Could not reach the AI'; }
    aiShow();
  });
  $('ai-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('ai-a').textContent); $('ai-by').textContent = '✓ Copied'; } catch { $('ai-by').textContent = 'Copy failed: select the text and copy it by hand'; } });
  $('ai-new').addEventListener('click', () => { aiHist = []; $('ai-a').textContent = ''; $('ai-by').textContent = 'New chat started'; });

  // ---------- 🔗 one-tap connect ----------
  const connect = async (platform) => {
    $('conn-msg').textContent = 'Opening the login…';
    const r = await api('/api/fans/admin/connect', { method: 'POST', body: JSON.stringify({ platform }) });
    const d = await r.json().catch(() => ({}));
    if (d.url) location.href = d.url; else { $('conn-msg').textContent = `❌ ${d.error || 'Could not start'}`; const k = document.getElementById('keys-box'); k.open = true; }
  };
  onTap($('conn-meta'), () => connect('meta'));
  onTap($('conn-threads'), () => connect('threads'));
  try { const m = new URLSearchParams(location.search).get('connect'); if (m) { $('conn-msg').textContent = m; history.replaceState(null, '', location.pathname); } } catch { /* */ }

  // ---------- 🎯 opportunities ----------
  const OP_ICON = { funding: '💶', playlist: '🎧', dj: '🎚️', radio: '📻', 'open call': '📡', media: '📰', grant: '🏛️', contest: '🏆' };
  let opCache = [];
  const showOpps = () => {
    const box = $('op-list'); box.replaceChildren();
    const st = $('op-filter').value, kind = $('op-kind').value;
    const rows = opCache.filter((o) => (!st || o.status === st) && (!kind || o.kind === kind)).slice(0, 40);
    if (!rows.length) { box.append(el('p', 'Nothing here yet: the scouts report every week.', 'muted')); return; }
    for (const o of rows) {
      const row = el('div', null, 'bot');
      const a = el('a', `${OP_ICON[o.kind] || '•'} ${o.title}`); a.href = o.url; a.target = '_blank'; a.rel = 'noopener';
      row.append(a, el('small', `${o.platform}${o.who ? ` · ${o.who}` : ''} · ${o.why || ''}`, 'muted'));
      if (o.email) row.append(el('small', `📇 ${o.email}${o.emailSource ? ' (published on their site)' : ''}`));
      const mailBtn = (text) => {
        const m = String(text).match(/^\s*Subject:\s*(.+)\n+([\s\S]*)$/i);
        const a2 = el('a', `📧 Send${o.email ? ` to ${o.email}` : ''}`, 'button');
        a2.href = `mailto:${o.email || ''}?subject=${encodeURIComponent(m ? m[1].trim() : 'Bleeding Debts 316')}&body=${encodeURIComponent(m ? m[2].trim() : text)}`;
        a2.addEventListener('click', () => { if (o.status === 'new') setTimeout(() => loadOpps({ id: o.id, status: 'pitched' }), 1500); });
        return a2;
      };
      if (o.draft && o.status === 'new') row.append(el('pre', o.draft, 'caption'), copyBtn(() => o.draft), mailBtn(o.draft));
      if (o.followDraft && o.status === 'pitched') row.append(el('b', '↩︎ Follow-up ready (10 days, sent once):'), el('pre', o.followDraft, 'caption'), copyBtn(() => o.followDraft), mailBtn(o.followDraft));
      const btns = el('div', null, 'row');
      const b = (label, body) => { const x = el('button', label, 'ghost'); x.type = 'button'; onTap(x, () => loadOpps({ id: o.id, ...body })); btns.append(x); };
      if (o.closer) row.append(el('b', '🤝 Closer kit (for your call, voice note or DM):'), el('pre', o.closer, 'caption'), copyBtn(() => o.closer));
      b(o.draft ? '✍️ New draft' : '✍️ Draft pitch', { pitch: true });
      b('🤝 Closer kit', { closer: true });
      if (o.status !== 'pitched') b('📨 Pitched', { status: 'pitched' });
      if (o.status !== 'won') b('🎉 Won', { status: 'won' });
      if (o.status !== 'no') b('✖ Not a fit', { status: 'no' });
      row.append(btns); box.append(row);
    }
  };
  const loadOpps = async (body = {}) => {
    const d = await (await api('/api/fans/admin/opps', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    opCache = d.opps || []; showOpps();
  };
  // 📬 Mail templates: fill the [brackets], keep it true, one song link, never attachments
  const SITE = 'https://bleedingdebts316.com';
  const SIGN = `Mr. D.I.P. & RUSH\nBleeding Debts 316 (Romania)\n${SITE}/en/\nPress kit: ${SITE}/en/press/`;
  const TEMPLATES = {
    'Playlist curator': `Subject: [Song] for [playlist name]?\n\nHi [name],\n\nI'm Mr. D.I.P. from Bleeding Debts 316, two guys from Romania making Christian metal after our day jobs, no label. I've been listening to [playlist name] and [a song on it] is why I'm writing: I think [song] could sit well next to it.\n\nListen (private link): [YouTube/Bandcamp/SoundCloud link]\n\nIf it's not a fit, no worries at all, and thanks for curating.\n\n${SIGN}`,
    'Radio airplay': `Subject: Airplay submission: Bleeding Debts 316 – [Song]\n\nHi [name / team],\n\nWe're Bleeding Debts 316, an independent Christian metal duo from Romania. We'd love [station/show] to consider [song] for airplay.\n\nSong: [link]  ·  Length: [m:ss]  ·  Clean lyrics: yes  ·  ISRC: [code]\nWhat it's about: [one honest line]\n\nHappy to record a short station ID or do an interview in English or Romanian.\n\nThank you for supporting independent artists,\n${SIGN}`,
    'DJ / show host': `Subject: A heavy one for [show name]\n\nHi [name],\n\nCaught your [show/mix] "[title]" and loved [specific moment]. We're Bleeding Debts 316 from Romania; [song] is [genre] with a hopeful heart.\n\nDownload/stream: [link]\n\nIf you play it, we'll share your show with our community (The Debt Collectors). Either way, thanks for the music.\n\n${SIGN}`,
    'Blog / magazine / podcast': `Subject: Story pitch: two guys, day jobs, no label, our own app\n\nHi [name],\n\nI read your piece on [article] and thought our story might fit [outlet]. Bleeding Debts 316 is two guys from Romania writing Christian metal after work, no label, and on 10 December we launch our own free app and site in 8 languages, with a fan community called The Debt Collectors.\n\nNew song: [link]\nPress kit, photos, bio: ${SITE}/en/press/\n\nWe can offer an exclusive interview or an acoustic clip. Thanks for reading!\n\n${SIGN}`,
    'Sponsor / brand (remote)': `Subject: Small partnership idea for our 10 December launch\n\nHi [name],\n\nWe're Bleeding Debts 316, a Christian metal duo from Romania. On 10 December we launch our own free app and site in 8 languages. We already love [their product] and wondered if a small partnership could work: we'd feature you in our launch posts (Facebook, Instagram, Bluesky), on the site's Collaborate page and in a Reel, in exchange for [gear/product/a small sponsorship].\n\nNo pressure: if the timing isn't right, thanks for reading.\n\n${SIGN}`,
    'Sync / licensing': `Subject: Licensing: heavy, hopeful tracks with instrumentals\n\nHi [name],\n\nWe're Bleeding Debts 316 (Romania). We own 100% of our masters and publishing and have [number] tracks with instrumental versions, suited to [trailers/games/sports/fitness].\n\nListen: [link]\n\nWe're flexible on fair terms and can deliver stems quickly.\n\n${SIGN}`,
    'Follow-up (once, after 10 days)': `Subject: Re: [original subject]\n\nHi [name],\n\njust a gentle nudge in case my note about [song] got buried. Totally fine if it's not a fit, thank you for your time either way.\n\n${SIGN}`,
    'Thank you (they said yes)': `Subject: Thank you!\n\nHi [name],\n\nthank you so much for [adding/playing/featuring] [song]. It means a lot to two guys doing this after work. We've shared it with our community. If there's ever anything we can do for you, just say.\n\n${SIGN}`,
  };
  const tsel = $('op-tpl');
  Object.keys(TEMPLATES).forEach((k) => { const opt = el('option', k); opt.value = k; tsel.append(opt); });
  const showTpl = () => { $('op-tpl-text').value = TEMPLATES[tsel.value] || ''; };
  tsel.addEventListener('change', showTpl); showTpl();
  $('op-tpl-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('op-tpl-text').value); $('op-tpl-copy').textContent = '✓ Copied'; } catch { /* */ } });
  $('op-tpl-mail').addEventListener('click', () => { const m = $('op-tpl-text').value.match(/^\s*Subject:\s*(.+)\n+([\s\S]*)$/i); location.href = `mailto:?subject=${encodeURIComponent(m ? m[1] : '')}&body=${encodeURIComponent(m ? m[2] : $('op-tpl-text').value)}`; });
  $('op-filter').addEventListener('change', showOpps);
  $('op-kind').addEventListener('change', showOpps);
  onTap($('op-add'), async () => {
    // a link pasted without https:// (example.com/playlist) gets it added instead of being refused
    const raw = $('op-url').value.trim(); const url = raw && !/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? `https://${raw}` : raw;
    if (!/^https?:\/\/\S+\.\S+/.test(url)) { $('op-msg').textContent = 'Paste the lead\'s link first (https://…).'; return; }
    $('op-msg').textContent = 'Adding…';
    await loadOpps({ add: { title: $('op-title').value, url, email: $('op-email').value } }); $('op-title').value = ''; $('op-url').value = ''; $('op-email').value = '';
    $('op-msg').textContent = 'Added ✅';
  });

  // ---------- 🤖 Claude desk ----------
  const loadDesk = async (body = {}) => {
    const d = await (await api('/api/fans/admin/claude-desk', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    const box = $('cd-list'); box.replaceChildren();
    for (const job of (d.jobs || []).slice().reverse()) {
      const row = el('div', null, 'bot');
      row.append(el('b', `${job.status === 'done' ? '✅' : '⏳'} ${job.text}`), el('small', `${job.by === 'band' ? 'you' : job.by} · ${new Date(job.date).toLocaleString()}${job.answered ? ` · answered ${new Date(job.answered).toLocaleString()}` : ' · waiting for Claude'}`, 'muted'));
      if (job.reply) row.append(el('pre', job.reply, 'caption'));
      const del = el('button', 'Remove', 'ghost'); del.type = 'button'; onTap(del, () => loadDesk({ remove: job.id }));
      row.append(del); box.append(row);
    }
  };
  // Which version of the site is live (so a push can be confirmed without guessing)
  const loadVersion = async () => { try { const v = await (await fetch('/version.json', { cache: 'no-store' })).json(); $('live-ver').textContent = `Live version: ${v.short || '?'} · built ${new Date(v.built).toLocaleString()}`; } catch { $('live-ver').textContent = ''; } };
  onTap($('cd-add'), async () => {
    const t = $('cd-text').value.trim(); if (t.length < 6) { $('cd-msg').textContent = 'Describe the job first (a few words at least).'; return; }
    $('cd-msg').textContent = 'Sending…'; await loadDesk({ add: t }); $('cd-text').value = ''; $('cd-msg').textContent = 'Sent ✅ Claude reads the desk at the start of every session.';
  });

  // ---------- 🐝 hive jobs ----------
  const loadHive = async (body = {}) => {
    const d = await (await api('/api/fans/admin/hive', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    const box = $('hj-list');
    box.replaceChildren();
    for (const job of (d.tasks || []).slice().reverse()) {
      const row = el('div', null, 'bot');
      row.append(el('b', `${job.status === 'done' ? '✅' : '⏳'} ${job.prompt}`), el('small', `${job.by === 'band' ? 'you' : 'Claude'} · ${new Date(job.date).toLocaleString()}${job.done ? ` · done ${new Date(job.done).toLocaleString()}` : ' · waiting for the next shift'}`, 'muted'));
      if (job.result) { row.append(el('pre', job.result, 'caption'), copyBtn(() => job.result)); }
      const del = el('button', 'Remove', 'ghost'); del.type = 'button'; onTap(del, () => loadHive({ remove: job.id }));
      row.append(del);
      box.append(row);
    }
  };
  onTap($('hj-add'), async () => {
    if ($('hj-text').value.trim().length <= 5) { $('hj-msg').textContent = 'Write the job first (a few words at least).'; return; }
    $('hj-msg').textContent = 'Adding…'; await loadHive({ add: $('hj-text').value, lang: $('hj-lang').value }); $('hj-text').value = ''; $('hj-msg').textContent = 'Added ✅ The Worker bee picks it up at the next shift.';
  });

  // ---------- 🪝 hook rule + 🧠 knowledge ----------
  const loadHookRule = async (body = {}) => {
    const d = await (await api('/api/fans/admin/hookrule', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    if (d.rule) { $('hr-text').value = d.rule; $('hr-meta').textContent = `Version ${d.version || 1}${d.by ? ` · by ${d.by}` : ''}${d.at ? ` · ${new Date(d.at).toLocaleString()}` : ''} · ${d.history?.length || 0} older version(s) kept`; }
    return d;
  };
  onTap($('hr-save'), async () => { if ($('hr-text').value.trim().length <= 40) { $('hr-msg').textContent = 'Write the Hook Rule first (over 40 characters).'; return; } await loadHookRule({ rule: $('hr-text').value }); $('hr-msg').textContent = 'Saved as a new version ✅'; });
  onTap($('hr-revert'), async () => { if (confirm('Go back to the previous version of the Hook Rule?')) { await loadHookRule({ revert: true }); $('hr-msg').textContent = 'Reverted ✅'; } });
  const loadKb = async (body = {}) => {
    const d = await (await api('/api/fans/admin/knowledge', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    if (d.link) $('kb-msg').textContent = d.link.ok ? `Learned ${d.link.insights} insight${d.link.insights === 1 ? '' : 's'} from ${d.link.host} ✅ (${Math.round(d.link.chars / 1000)}k characters read)` : `Not learned: ${d.link.error}`;
    const box = $('kb-list');
    box.replaceChildren();
    if (d.insights?.length) { box.append(el('b', '✨ What the hive learned (used in every post):')); const ul = el('ul'); d.insights.slice(0, 10).forEach((x) => ul.append(el('li', x))); box.append(ul); }
    for (const k of d.kb || []) {
      const row = el('div', null, 'bot');
      row.append(el('b', `📄 ${k.title}`), el('small', `${new Date(k.date).toLocaleString()} · ${Math.round(k.chars / 1000)}k characters${k.source ? ` · ${k.source}` : ''}`, 'muted'));
      const del = el('button', 'Remove', 'ghost'); del.type = 'button'; onTap(del, () => loadKb({ remove: k.id }));
      row.append(del); box.append(row);
    }
    return d;
  };
  $('kb-add').addEventListener('click', async () => {
    const text = $('kb-text').value.trim(); const source = $('kb-src').value.trim();
    if (text.length <= 200 && !source) { $('kb-msg').textContent = 'Paste the whole transcript (over 200 characters) or give a link to a public article.'; return; }
    $('kb-add').disabled = true;
    $('kb-msg').textContent = text.length > 200 ? 'Reading and learning… (up to a minute)' : 'Reading the page and learning… (up to a minute)';
    const d = await loadKb({ title: $('kb-title').value, source, text }).finally(() => { $('kb-add').disabled = false; });
    if (d?.link && !d.link.ok) return; // the reason stays on screen; the fields stay filled so the band can paste the text
    if (!d?.link) $('kb-msg').textContent = 'Learned ✅ The insights now guide every post.';
    $('kb-text').value = ''; $('kb-title').value = ''; $('kb-src').value = '';
  });

  // ---------- 📘 Playbook ----------
  const loadPlaybook = async (body = {}) => {
    const d = await (await api('/api/fans/admin/playbook', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    if (d.playbook) $('pb-text').value = d.playbook;
    return d;
  };
  onTap($('pb-save'), async () => { await loadPlaybook({ playbook: $('pb-text').value }); $('pb-msg').textContent = 'Saved ✅ Every writer bot uses it from now on.'; });
  onTap($('pb-reset'), async () => { if (confirm('Go back to the default Playbook?')) { await loadPlaybook({ playbook: '' }); $('pb-msg').textContent = 'Back to the default ✅'; } });
  const showTip = (b) => {
    const tip = b?.results?.promptCoach?.tip;
    if (!tip) return;
    $('pb-tip-text').textContent = tip; $('pb-tip').hidden = false;
  };
  onTap($('pb-apply'), async () => {
    const tip = $('pb-tip-text').textContent;
    if (!tip || $('pb-text').value.includes(tip)) return;
    $('pb-text').value = `${$('pb-text').value.trim()}\n${tip}`;
    await loadPlaybook({ playbook: $('pb-text').value });
    $('pb-msg').textContent = 'Added and saved ✅';
  });

  // ---------- 🤝 inbox ----------
  const copyBtn = (text, label = '📋 Copy') => { const b = el('button', label, 'ghost'); b.type = 'button'; b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text()); b.textContent = '✓ Copied'; } catch { /* no clipboard */ } }); return b; };
  const loadInbox = async (body = {}) => {
    const d = await (await api('/api/fans/admin/inbox', { method: 'POST', body: JSON.stringify(body) })).json().catch(() => ({}));
    const box = $('inbox');
    box.replaceChildren();
    if (!d.inbox?.length) { box.append(el('p', 'No messages yet. Artists, partners and charities write to you from the Collaborate page.', 'muted')); return; }
    const icon = { artist: '🎸', partner: '🤝', charity: '❤️' };
    for (const m of d.inbox) {
      const row = el('div', null, 'bot');
      row.append(el('b', `${m.status === 'replied' ? '✅' : '🆕'} ${icon[m.type] || ''} ${m.name} · ${m.email}`), el('small', `${new Date(m.date).toLocaleString()} · ${m.type} · ${m.lang}`, 'muted'));
      if (m.link) { const a = el('a', m.link); a.href = m.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.append(a); }
      row.append(el('p', m.message));
      const draft = el('pre', m.draft || null, 'caption'); draft.hidden = !m.draft;
      const actions = el('div', null, 'row');
      const write = el('button', '✍️ Draft reply', 'ghost'); write.type = 'button';
      onTap(write, async () => {
        draft.hidden = false; draft.textContent = 'Writing…';
        const r = await (await api('/api/fans/admin/inbox', { method: 'POST', body: JSON.stringify({ reply: m.id }) })).json().catch(() => ({}));
        draft.textContent = r.draft || r.error || 'Could not write a draft.';
      });
      const mail = el('a', '📧 Open e-mail'); mail.className = 'ghost-link'; mail.href = `mailto:${m.email}?subject=${encodeURIComponent('Bleeding Debts 316')}`;
      const done = el('button', 'Mark replied', 'ghost'); done.type = 'button'; onTap(done, () => loadInbox({ done: m.id }));
      const del = el('button', 'Delete (removes their data)', 'ghost'); del.type = 'button'; onTap(del, async () => { if (confirm('Delete this message and the sender\'s details?')) await loadInbox({ delete: m.id }); });
      actions.append(write, copyBtn(() => draft.textContent), mail, done, del);
      row.append(draft, actions);
      box.append(row);
    }
  };
  onTap($('o-write'), async () => {
    $('o-out').hidden = false; $('o-out').textContent = 'Writing…';
    const r = await (await api('/api/fans/admin/outreach', { method: 'POST', body: JSON.stringify({ target: $('o-target').value, kind: $('o-kind').value, lang: $('o-lang').value, notes: $('o-notes').value }) })).json().catch(() => ({}));
    $('o-out').textContent = r.draft || r.error || 'Could not write a draft.';
    if (r.draft && !$('o-out').nextElementSibling?.matches('.copy-o')) { const b = copyBtn(() => $('o-out').textContent, '📋 Copy e-mail'); b.classList.add('copy-o'); $('o-out').after(b); }
  });

  // ---------- 🏆 milestones ----------
  const loadMilestones = async () => {
    const d = await (await api('/api/fans/admin/milestones', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    $('ms-text').value = (d.milestones || []).map((m) => [m.title, m.current, m.goal, m.reward].join(' | ')).join('\n');
    // RM-06: sign-ups the site recorded since 23 Dec (not public: copy into the newsletter line when they match Web3Forms)
    if (Number.isFinite(d.newsletterRecorded)) $('ms-msg').textContent = `📰 Newsletter sign-ups recorded on the site: ${d.newsletterRecorded}. Launch and founders count by themselves.`;
  };
  onTap($('ms-save'), async () => {
    const milestones = $('ms-text').value.split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([title, current, goal, reward]) => ({ title, current, goal, reward }));
    const r = await api('/api/fans/admin/milestones', { method: 'POST', body: JSON.stringify({ milestones }) });
    await r.json().catch(() => ({}));
    $('ms-msg').textContent = r.ok ? 'Saved ✅' : 'Could not save.';
    if (r.ok) loadMilestones();
  });

  // ---------- 🏛️ Council direction ----------
  const loadCouncil = async () => {
    const d = await (await api('/api/wall/admin/council', { method: 'POST', body: '{}' })).json().catch(() => ({}));
    $('council-note').value = d.note || '';
  };
  onTap($('council-save'), async () => {
    const r = await api('/api/wall/admin/council', { method: 'POST', body: JSON.stringify({ note: $('council-note').value }) });
    await r.json().catch(() => ({}));
    $('council-msg').textContent = r.ok ? 'Saved ✅ The board will follow it from the next shift.' : 'Could not save.';
  });

  // ---------- login ----------
  const enter = async () => {
    const r = await api('/api/wall/admin/check', { method: 'POST', body: '{}' });
    const d = await r.json().catch(() => ({})); // always read the answer, so the request is finished and its connection freed
    if (r.ok) {
      $('login').hidden = true; $('panel').hidden = false; $('login-msg').textContent = '';
      // the key that just worked replaces any saved one; without "Remember" nothing (not even an old key) stays saved
      try { if ($('remember').checked) localStorage.setItem('bd316-admin', key); else localStorage.removeItem('bd316-admin'); } catch { /* private mode */ }
      load(); loadReport(); loadTodo(); loadLaunch(); loadVault(); loadFounders(); loadCouncil(); loadMilestones(); loadInbox(); loadKit(); loadPlaybook(); loadHive(); loadDesk(); loadVersion(); loadStudio(); loadPromo(); loadHookRule(); loadKb(); loadOpps(); loadCyber();
    } else {
      // a refused key is never kept: otherwise it is retried on every visit and sent by other tools (Lab AI helper)
      if (r.status === 401 || r.status === 403) { try { localStorage.removeItem('bd316-admin'); } catch { /* private mode */ } }
      $('login-msg').textContent = d.error || 'Could not log in.';
    }
  };
  onTap($('enter'), () => {
    const typed = $('key').value.trim();
    if (!typed) { $('login-msg').textContent = 'Paste the admin key first.'; $('key').focus(); return undefined; }
    key = typed; $('login-msg').textContent = 'Checking the key…'; return enter();
  });
  if (key) enter();

  // ---------- 🧹 clear cache & refresh ----------
  // Removes this site's own saved data (bd316* in localStorage/sessionStorage), keeps the admin key only when it was
  // saved with "Remember", empties Cache Storage, asks service workers to update (as /heal.js does), then reloads.
  onTap($('clear-cache'), async () => {
    $('clear-msg').textContent = 'Clearing…';
    let kept = null;
    try { kept = localStorage.getItem('bd316-admin'); } catch { kept = null; }
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        const s = window[store];
        const mine = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith('bd316')) mine.push(k); }
        mine.forEach((k) => s.removeItem(k));
      } catch { $('clear-msg').textContent = `Could not clear ${store} (private mode?): still refreshing…`; }
    }
    try { if (kept) localStorage.setItem('bd316-admin', kept); } catch { kept = null; }
    const capped = (p) => Promise.race([p, new Promise((ok) => { setTimeout(ok, 3000); })]); // a stuck cache or worker never blocks the refresh
    try { if (window.caches) await capped(caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k))))); } catch { $('clear-msg').textContent = 'Cache Storage could not be emptied: refreshing anyway…'; }
    try { if (navigator.serviceWorker) await capped(navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.update())))); } catch { $('clear-msg').textContent = 'Service worker update failed: refreshing anyway…'; }
    location.reload();
    return new Promise(() => {}); // stays busy until the page is gone
  });

  // ---------- tabs ----------
  let tab = 'none';
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document.querySelectorAll('.tab').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
    if (tab === 'video' || tab === 'link') $('on-videos').checked = true;
  }));

  // ---------- photo: resized in the browser to max 1600 px JPEG (fast, small, no EXIF location) ----------
  let photo = null;
  $('photo').addEventListener('change', async () => {
    const f = $('photo').files[0];
    if (!f) { photo = null; $('preview').hidden = true; return; }
    const bmp = await createImageBitmap(f);
    const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    photo = c.toDataURL('image/jpeg', 0.82);
    $('preview').src = photo; $('preview').hidden = false;
  });

  // ---------- video editor (trim, crop to a format, caption, logo, mute, quality) ----------
  const vsrc = $('vsrc');
  let vfile = null; let edited = null; let editedVertical = false; let audio = null; let logoImg = null;
  const fmt = (t) => `${t.toFixed(1)} s`;
  const pickType = () => ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));

  // White band logo for the watermark (the site logo is an SVG <symbol>)
  fetch('/logo.svg').then((r) => r.text()).then((svg) => {
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1] || '0 0 1224 616';
    const inner = svg.replace(/^[\s\S]*?<symbol[^>]*>/, '').replace(/<\/symbol>[\s\S]*$/, '').replace(/currentColor/g, '#fff');
    const img = new Image();
    img.onload = () => { logoImg = img; };
    img.src = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`], { type: 'image/svg+xml' }));
  }).catch(() => {});

  $('vfile').addEventListener('change', () => {
    vfile = $('vfile').files[0] || null; edited = null; $('v-result').hidden = true; $('v-msg').textContent = '';
    if (!vfile) { $('editor').hidden = true; return; }
    vsrc.src = URL.createObjectURL(vfile);
    $('editor').hidden = false;
    $('v-msg').textContent = `${vfile.name} · ${mb(vfile.size)}${vfile.size > MAX_VIDEO ? ' · too big to post as it is: tap "Apply edits" (shorter or "Small file")' : ''}`;
  });
  vsrc.addEventListener('loadedmetadata', () => {
    const d = Math.floor(vsrc.duration * 10) / 10 || 0;
    for (const id of ['v-start', 'v-end']) $(id).max = String(d);
    $('v-start').value = '0'; $('v-end').value = String(Math.min(d, 90));
    $('o-start').textContent = fmt(0); $('o-end').textContent = fmt(Number($('v-end').value));
  });
  $('v-start').addEventListener('input', () => {
    if (Number($('v-start').value) > Number($('v-end').value) - 0.5) $('v-start').value = String(Math.max(0, Number($('v-end').value) - 0.5));
    $('o-start').textContent = fmt(Number($('v-start').value)); vsrc.currentTime = Number($('v-start').value);
  });
  $('v-end').addEventListener('input', () => {
    if (Number($('v-end').value) < Number($('v-start').value) + 0.5) $('v-end').value = String(Number($('v-start').value) + 0.5);
    $('o-end').textContent = fmt(Number($('v-end').value)); vsrc.currentTime = Number($('v-end').value);
  });
  $('v-pos').addEventListener('input', () => { const v = Number($('v-pos').value); $('o-pos').textContent = v === 50 ? 'centre' : v < 50 ? 'left / top' : 'right / bottom'; });

  // Output size and the part of the source frame to keep
  const layout = () => {
    const sw = vsrc.videoWidth, sh = vsrc.videoHeight;
    const f = $('v-format').value;
    const ratio = f === 'original' ? sw / sh : { '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9 }[f];
    let cw = sw, ch = sh;
    if (sw / sh > ratio) cw = sh * ratio; else ch = sw / ratio;
    const pos = Number($('v-pos').value) / 100;
    const cx = (sw - cw) * pos, cy = (sh - ch) * pos;
    const long = 1280; // longest side of the output
    const scale = Math.min(1, long / Math.max(cw, ch));
    const ow = Math.round(cw * scale / 2) * 2, oh = Math.round(ch * scale / 2) * 2;
    return { cx, cy, cw, ch, ow, oh };
  };

  $('v-render').addEventListener('click', async () => {
    const type = pickType();
    if (!type) { $('v-msg').textContent = 'This browser cannot edit videos. Use Chrome or Safari (up to date).'; return; }
    if (!vsrc.videoWidth) { $('v-msg').textContent = 'The video is still loading…'; return; }
    const start = Number($('v-start').value), end = Number($('v-end').value);
    const L = layout();
    const canvas = $('vcanvas'); canvas.width = L.ow; canvas.height = L.oh;
    const ctx = canvas.getContext('2d');
    const caption = $('v-caption').value.trim();
    const stream = canvas.captureStream(30);
    if (!$('v-mute').checked) {
      try {
        if (!audio) { const ac = new AudioContext(); audio = { ac, dest: ac.createMediaStreamDestination() }; ac.createMediaElementSource(vsrc).connect(audio.dest); }
        await audio.ac.resume();
        audio.dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      } catch { /* no audio track available: video only */ }
    }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Number($('v-quality').value), audioBitsPerSecond: 128000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });

    const draw = () => {
      ctx.drawImage(vsrc, L.cx, L.cy, L.cw, L.ch, 0, 0, L.ow, L.oh);
      if (logoImg && $('v-logo').checked) {
        const w = L.ow * 0.22, h = w * (logoImg.naturalHeight || 616) / (logoImg.naturalWidth || 1224);
        ctx.globalAlpha = 0.85; ctx.drawImage(logoImg, L.ow - w - L.ow * 0.04, L.oh * 0.03, w, h); ctx.globalAlpha = 1;
      }
      if (caption) {
        const size = Math.round(Math.min(L.ow, L.oh) * 0.065);
        ctx.font = `800 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.lineWidth = Math.max(2, size / 7); ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = '#fff';
        const y = L.oh - L.oh * (L.oh > L.ow ? 0.2 : 0.08); // reels: above the Instagram/TikTok buttons
        ctx.strokeText(caption, L.ow / 2, y, L.ow * 0.9); ctx.fillText(caption, L.ow / 2, y, L.ow * 0.9);
      }
    };
    $('v-render').disabled = true; $('v-progress').hidden = false; $('v-progress').value = 0;
    $('v-msg').textContent = 'Applying edits… keep this page open.';
    vsrc.pause(); vsrc.muted = false; vsrc.controls = false;
    vsrc.currentTime = start;
    await new Promise((r) => vsrc.addEventListener('seeked', r, { once: true }));
    draw();
    rec.start(1000);
    await vsrc.play();
    await new Promise((resolve) => {
      const tick = () => {
        draw();
        $('v-progress').value = Math.min(1, (vsrc.currentTime - start) / (end - start));
        if (vsrc.currentTime >= end || vsrc.ended) { vsrc.pause(); resolve(); return; }
        if (vsrc.requestVideoFrameCallback) vsrc.requestVideoFrameCallback(tick); else requestAnimationFrame(tick);
      };
      tick();
    });
    rec.stop(); await done;
    vsrc.controls = true;
    edited = new Blob(chunks, { type: type.split(';')[0] });
    editedVertical = L.oh > L.ow;
    const url = URL.createObjectURL(edited);
    $('vout').src = url;
    $('v-download').href = url;
    $('v-download').download = `bleedingdebts316-${Date.now()}.${edited.type === 'video/mp4' ? 'mp4' : 'webm'}`;
    $('v-result').hidden = false; $('v-progress').hidden = true; $('v-render').disabled = false;
    $('v-msg').textContent = `Done: ${mb(edited.size)}${edited.size > MAX_VIDEO ? ' · still over 24 MB: make it shorter or pick "Small file"' : ' · ready to post'}${edited.type === 'video/webm' ? ' · WebM: for Instagram, Safari on iPhone saves MP4' : ''}`;
  });

  // ---------- ✍️ captions (copywriter bot) ----------
  let lastCaption = 0; // the server allows one caption every 8 s: wait here instead of sending a request it refuses
  const caption = async (text, kind, outEl, btn) => {
    const wait = Math.ceil((lastCaption + 8500 - Date.now()) / 1000);
    if (wait > 0) { outEl.hidden = false; outEl.textContent = `One caption every few seconds: try again in ${wait} s.`; return; }
    lastCaption = Date.now();
    btn.disabled = true; outEl.hidden = false; outEl.textContent = 'Writing…';
    try {
      const r = await api('/api/wall/admin/caption', { method: 'POST', body: JSON.stringify({ text, kind }) });
      const d = await r.json().catch(() => ({})); lastCaption = Date.now(); // the server's 8 s window started before this answer
      outEl.textContent = d.caption || d.error || 'Could not write a caption.';
      if (d.caption) {
        const copy = el('button', '📋 Copy', 'ghost'); copy.type = 'button';
        copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(d.caption); copy.textContent = '✓ Copied'; } catch { /* no clipboard */ } });
        outEl.after(copy);
      }
    } catch (e) {
      outEl.textContent = `Could not reach the caption writer (${e?.message || 'network error'}). Try again.`;
    } finally {
      btn.disabled = false; // a dropped connection never leaves the button disabled
    }
  };
  $('caption').addEventListener('click', () => caption($('text').value.trim(), tab === 'video' || tab === 'link' ? 'video / reel' : tab === 'photo' ? 'photo' : 'text post', $('caption-out'), $('caption')));

  // ---------- 📤 share to socials (phone share menu: the band posts by hand, so no platform rule is broken) ----------
  const TAGS = '#bleedingdebts316 #metal #romania #newmusic #metalband';
  const shareSocial = async ({ text, caption, file, link }, btn) => {
    const body = (caption || [text, link, TAGS].filter(Boolean).join('\n\n')).trim();
    try { await navigator.clipboard.writeText(body); } catch { /* clipboard blocked: the text is also passed to the share menu */ }
    const old = btn.textContent;
    try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: body });
      else if (navigator.share) await navigator.share({ text: body, url: link || location.origin });
      else { alert('Caption copied. Open Instagram / TikTok / YouTube and paste it with your video.'); return; }
      btn.textContent = '✓ Shared: paste the caption if the app did not fill it';
    } catch { btn.textContent = '✓ Caption copied'; }
    setTimeout(() => { btn.textContent = old; }, 4000);
  };
  const fileFrom = async (url, name) => {
    const b = await (await fetch(url)).blob();
    return new File([b], name, { type: b.type });
  };
  let lastShare = null;
  $('share-new-btn').addEventListener('click', () => lastShare && shareSocial(lastShare, $('share-new-btn')));

  // ---------- post ----------
  const msg = (t) => { $('post-msg').textContent = t; };
  $('post').addEventListener('click', async () => {
    const text = $('text').value.trim();
    const body = { title: $('title').value.trim(), text, onWall: $('on-wall').checked, onVideos: $('on-videos').checked, caption: $('caption-out').hidden ? '' : $('caption-out').textContent };
    let video = null;
    if (tab === 'photo') { if (!photo) return msg('Choose a photo first.'); body.image = photo; }
    if (tab === 'link') { const l = $('link').value.trim(); if (!l) return msg('Paste the link to the reel or video first.'); body.link = l; }
    if (tab === 'video') {
      video = edited || vfile;
      if (!video) return msg('Choose a video first.');
      if (video.size > MAX_VIDEO) return msg(`The video is ${mb(video.size)}; the limit is 24 MB. Tap "Apply edits" with a shorter clip or "Small file".`);
      const t = (video.type || '').split(';')[0];
      if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(t)) return msg('Use an MP4, MOV or WebM video (or tap "Apply edits" first).');
      body.hasVideo = true;
      body.vertical = edited ? editedVertical : vsrc.videoHeight > vsrc.videoWidth;
    }
    if (!text && !body.title && tab === 'none') return msg('Write something first.');
    if (!body.onWall && !body.onVideos) return msg('Choose where to show it (fan wall and/or Videos page).');
    if (body.onVideos && !body.link && !video) body.onVideos = false; // the Videos page only lists videos and reels
    $('post').disabled = true; msg('Posting…');
    try {
      const r = await api('/api/wall/admin/post', { method: 'POST', body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not post.');
      if (video) {
        msg(`Uploading the video (${mb(video.size)})…`);
        $('post-progress').hidden = false; $('post-progress').removeAttribute('value');
        const up = await fetch(`/api/wall/admin/media/${d.post.id}`, { method: 'PUT', headers: { Authorization: `Bearer ${key}`, 'Content-Type': (video.type || 'video/mp4').split(';')[0] }, body: video });
        $('post-progress').hidden = true;
        if (!up.ok) {
          const e = await up.json().catch(() => ({}));
          await send(`/api/wall/admin/post/${d.post.id}`, { method: 'DELETE' });
          throw new Error(e.error || 'The video upload failed. Try again.');
        }
      }
      msg('Posted ✅');
      const ext = video ? ((video.type || '').includes('webm') ? 'webm' : 'mp4') : 'jpg';
      lastShare = {
        text, caption: body.caption, link: body.link,
        file: video ? new File([video], `bleedingdebts316.${ext}`, { type: (video.type || 'video/mp4').split(';')[0] })
          : photo ? await fileFrom(photo, 'bleedingdebts316.jpg') : null,
      };
      $('share-new').hidden = false;
      $('text').value = ''; $('title').value = ''; $('photo').value = ''; photo = null; $('preview').hidden = true; $('link').value = '';
      $('vfile').value = ''; vfile = null; edited = null; $('editor').hidden = true;
      load();
    } catch (e) { msg(String(e.message || e)); }
    $('post').disabled = false;
  });
})();
