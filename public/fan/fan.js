/* Fan pass page: shows the pass from fanpass.js, sends the anonymous survey to /api/survey, gives the reward
   (Fan voice badge + one bonus puzzle piece in the /play/ library) and shows how fans voted. */
(() => {
  const $ = (s) => document.querySelector(s);
  const FP = window.FanPass;
  const SONG_LABEL = { 'not-yet': "Haven't picked yet" };
  const MORE_LABEL = { songs: 'New songs', videos: 'Music videos', live: 'Live shows', games: 'Games and secrets', merch: 'Merch', behind: 'Behind the scenes', faith: 'Faith talks and verses' };

  const render = () => {
    const d = FP.data(), lv = FP.level(d.points);
    $('[data-level]').textContent = `${lv.name}`;
    $('[data-points]').textContent = d.points.toLocaleString();
    $('[data-streak]').textContent = String(d.streak || 0);
    const prev = FP.LEVELS[lv.n - 1][0], pct = lv.next ? Math.round(((d.points - prev) / (lv.next - prev)) * 100) : 100;
    $('[data-bar]').style.width = `${Math.max(3, Math.min(100, pct))}%`; $('[data-bar-wrap]').setAttribute('aria-valuenow', String(pct));
    $('[data-next]').textContent = lv.next ? `${lv.next - d.points} points to ${lv.nextName} · best streak ${d.best || 0} days` : `Top level reached · best streak ${d.best || 0} days`;
    const ul = $('[data-badges]'); ul.replaceChildren();
    for (const [id, [ic, name, how, pts]] of Object.entries(FP.BADGES)) {
      const li = document.createElement('li'); const got = d.badges[id]; li.className = got ? '' : 'locked';
      const i = document.createElement('span'); i.className = 'ic'; i.textContent = ic; i.setAttribute('aria-hidden', 'true');
      const b = document.createElement('b'); b.textContent = got ? name : `${name} 🔒`;
      const sm = document.createElement('small'); sm.textContent = got ? `${how} · +${pts}` : `${how} (+${pts})`;
      li.append(i, b, sm); ul.append(li);
    }
  };

  // one bonus piece for the games library (the photo that needs one most)
  const bonusPiece = () => {
    try {
      const k = 'bd316play:library', d = JSON.parse(localStorage.getItem(k) || 'null') || { photos: Array.from({ length: 6 }, () => ({ platform: 0, runner: 0, blocks: 0, done: false })) };
      const p = d.photos.find((x) => !x.done && x.platform + x.runner + x.blocks < 9); if (!p) return false;
      const g = ['platform', 'runner', 'blocks'].filter((x) => p[x] < 3).sort((a, b) => p[a] - p[b])[0]; p[g]++;
      localStorage.setItem(k, JSON.stringify(d)); FP.earn('piece', true); return true;
    } catch { return false; }
  };

  const bars = (el, counts, labels, mine) => {
    el.replaceChildren(); const tot = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
    Object.entries(counts).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
      const row = document.createElement('div'); row.className = 'row-r' + (mine.includes(k) ? ' mine' : '');
      const n = document.createElement('span'); n.textContent = labels[k] ?? k;
      const rb = document.createElement('span'); rb.className = 'rb'; const i = document.createElement('i'); i.style.width = `${Math.round((v / tot) * 100)}%`; rb.append(i);
      const c = document.createElement('span'); c.textContent = `${Math.round((v / tot) * 100)}%`;
      row.append(n, rb, c); el.append(row);
    });
    if (!el.children.length) el.textContent = 'No votes yet.';
  };
  const showResults = (r, mine = { song: [], more: [] }) => {
    $('[data-results]').hidden = false;
    $('[data-total]').textContent = `${r.total} fan${r.total === 1 ? '' : 's'} answered so far. Your picks are in gold.`;
    bars($('[data-r-song]'), r.song || {}, SONG_LABEL, mine.song); bars($('[data-r-more]'), r.more || {}, MORE_LABEL, mine.more);
  };

  const form = $('[data-form]'), msg = $('[data-msg]');
  let round = 'current';
  const doneKey = () => `bd316fan:survey:${round}`;
  const mineSaved = () => { try { return JSON.parse(localStorage.getItem(doneKey()) || 'null'); } catch { return null; } };
  fetch('/api/survey').then((r) => r.json()).then((r) => { round = r.round || round; const m = mineSaved(); if (m) { $('[data-survey]').hidden = true; showResults(r, m); } }).catch(() => {});

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const body = { song: fd.get('song') || '', more: fd.getAll('more[]'), found: fd.get('found') || '', idea: String(fd.get('idea') || '').trim(), website: fd.get('website') || '' };
    if (!body.song && !body.more.length && !body.found && !body.idea) { msg.textContent = 'Pick at least one answer first.'; return; }
    const btn = form.querySelector('button[type="submit"]'); btn.disabled = true; msg.textContent = 'Sending…';
    try {
      const r = await fetch('/api/survey', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { msg.textContent = d.error || 'Could not send. Try again later.'; btn.disabled = false; return; }
      round = d.round || round;
      const mine = { song: body.song ? [body.song] : [], more: body.more };
      try { localStorage.setItem(doneKey(), JSON.stringify(mine)); } catch { /* */ }
      FP.earn('voice'); const piece = bonusPiece();
      $('[data-survey]').hidden = true;
      showResults(d, mine);
      const thanks = document.createElement('p'); thanks.className = 'msg'; thanks.textContent = `🙏 Thank you! The band reads every answer.${piece ? ' 🧩 A bonus puzzle piece is waiting in your library on Play.' : ''}`;
      $('[data-results]').prepend(thanks);
      render();
    } catch { msg.textContent = 'Offline: your answers were not sent.'; btn.disabled = false; }
  });

  render();
})();
