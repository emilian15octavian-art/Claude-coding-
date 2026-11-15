/* Bleeding Debts 316 · Play: three original mini-games with a shared prize system and leaderboard.
   Riff Runner (endless runner) · Debt Blocks (falling blocks) · Piece by Piece (photo puzzle).
   Every game feeds a points bank: each 1,000 points wins a puzzle piece; 9 pieces complete a photo, which then
   unlocks at full size as a wallpaper. Scores can be sent to the weekly / all-time leaderboard (/api/games). */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('bd316play:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('bd316play:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const PHOTOS = [1, 2, 3, 4, 5, 6].map((n) => ({ n, img: `img/p${n}.jpg`, wall: `img/wall${n}.jpg` }));
  const PER_PHOTO = 9, POINTS_PER_PIECE = 1000;

  // ---------- prizes: points bank -> pieces -> photos ----------
  const prize = {
    pieces: () => store.get('pieces', 0),
    bank: () => store.get('bank', 0),
    add(points) { // returns how many new pieces were won
      let bank = prize.bank() + Math.max(0, Math.floor(points)), won = 0;
      const max = PHOTOS.length * PER_PHOTO;
      while (bank >= POINTS_PER_PIECE && prize.pieces() + won < max) { bank -= POINTS_PER_PIECE; won++; }
      store.set('bank', bank); if (won) store.set('pieces', prize.pieces() + won);
      prize.show(); return won;
    },
    show() {
      $('[data-pieces]').textContent = String(prize.pieces());
      const box = $('[data-collection]'); if (!box) return;
      box.replaceChildren();
      const have = prize.pieces();
      PHOTOS.forEach((p, i) => {
        const got = Math.max(0, Math.min(PER_PHOTO, have - i * PER_PHOTO));
        const card = document.createElement('div'); card.className = 'card';
        const img = document.createElement('img'); img.src = p.img; img.alt = ''; img.loading = 'lazy'; card.append(img);
        const g = document.createElement('div'); g.className = 'grid'; g.style.gridTemplateColumns = 'repeat(3, 1fr)';
        for (let k = 0; k < PER_PHOTO; k++) { const c = document.createElement('i'); if (k < got) c.className = 'have'; g.append(c); }
        card.append(g);
        const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = got === PER_PHOTO ? `Photo ${p.n} · unlocked` : `Photo ${p.n} · ${got}/${PER_PHOTO}`; card.append(lbl);
        if (got === PER_PHOTO) { const a = document.createElement('a'); a.className = 'dl'; a.href = p.wall; a.download = `bleeding-debts-316-wallpaper-${p.n}.jpg`; a.textContent = '⬇ Wallpaper'; card.append(a); }
        box.append(card);
      });
    },
  };

  // ---------- leaderboard ----------
  let sbGame = 'runner', sbMode = 'week', sbData = null;
  const NAMES = { runner: 'Riff Runner', blocks: 'Debt Blocks', puzzle: 'Piece by Piece' };
  const sbRender = () => {
    const list = $('[data-sb-list]'); list.replaceChildren();
    $('[data-sb-game]').textContent = `· ${NAMES[sbGame]}`;
    const rows = sbData?.[sbMode] ?? [];
    if (!rows.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = sbData ? 'No scores yet. Be the first!' : 'Leaderboard is offline right now.'; list.append(li); return; }
    for (const r of rows) { const li = document.createElement('li'); const n = document.createElement('span'); n.textContent = r.name; const b = document.createElement('b'); b.textContent = Number(r.score).toLocaleString(); li.append(n, b); list.append(li); }
  };
  const sbLoad = async (game) => { sbGame = game; sbData = null; sbRender(); try { const r = await fetch(`/api/games?game=${game}`); sbData = r.ok ? await r.json() : null; } catch { sbData = null; } sbRender(); };
  $$('[data-sb]').forEach((b) => b.addEventListener('click', () => { sbMode = b.dataset.sb; $$('[data-sb]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); sbRender(); }));

  // ---------- end-of-game dialog ----------
  const end = $('[data-end]');
  let last = null; // { game, score, seconds }
  const finish = (game, score, seconds, title = 'Game over') => {
    score = Math.max(0, Math.floor(score));
    const bestKey = `best:${game}`, best = store.get(bestKey, 0), isBest = score > best;
    if (isBest) store.set(bestKey, score);
    const won = prize.add(score);
    last = { game, score, seconds };
    $('[data-end-title]').textContent = isBest && score > 0 ? '🔥 New personal best!' : title;
    $('[data-end-score]').textContent = score.toLocaleString();
    $('[data-end-best]').textContent = isBest ? '' : `(best ${best.toLocaleString()})`;
    const pw = $('[data-end-piece]'); pw.hidden = !won; pw.textContent = won > 1 ? `🧩 You won ${won} puzzle pieces!` : '🧩 You won a puzzle piece!';
    $('[data-end-msg]').textContent = '';
    $('[data-name]').value = store.get('name', '');
    const submit = $('[data-submit]'); submit.disabled = score <= 0 || seconds < 3;
    try { end.showModal(); } catch { end.setAttribute('open', ''); }
    updateBest();
  };
  $('[data-submit]').addEventListener('click', async () => {
    if (!last) return;
    const name = $('[data-name]').value.trim(), msg = $('[data-end-msg]');
    if (name.length < 2) { msg.textContent = 'Pick a name (2+ characters).'; return; }
    store.set('name', name); msg.textContent = 'Saving…'; $('[data-submit]').disabled = true;
    try {
      const r = await fetch('/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...last, name }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { msg.textContent = d.error || 'Could not save the score.'; $('[data-submit]').disabled = false; return; }
      msg.textContent = d.rank ? `Saved! You are #${d.rank} this week.` : 'Saved!';
      sbData = d; sbGame = last.game; sbRender(); last = null;
    } catch { msg.textContent = 'Offline: the score was not saved.'; $('[data-submit]').disabled = false; }
  });
  $('[data-again]').addEventListener('click', () => { end.close(); current?.start(); });

  // ---------- input helpers ----------
  const swipe = (el, on) => { // on(dir) with dir in left/right/up/down/tap
    let x0 = 0, y0 = 0, t0 = 0, active = false;
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); active = true; try { el.setPointerCapture(e.pointerId); } catch { /* */ } });
    el.addEventListener('pointerup', (e) => {
      if (!active) return; active = false;
      const dx = e.clientX - x0, dy = e.clientY - y0, ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 18 && ay < 18) return on('tap');
      if (ax > ay) on(dx > 0 ? 'right' : 'left'); else on(dy > 0 ? 'down' : 'up', { fast: performance.now() - t0 < 250 });
    });
  };
  const keyMap = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'drop' };

  // =====================================================================================
  // 🏃 RIFF RUNNER — three lanes, jump the debt bills, dodge the walls, catch the notes
  // =====================================================================================
  const runner = (() => {
    const panel = $('[data-game="runner"]'), cv = $('canvas', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    const W = cv.width, H = cv.height, LX = [W / 6, W / 2, (W * 5) / 6], PY = H - 90;
    let st = null, raf = 0, prev = 0;
    const reset = () => ({ lane: 1, x: LX[1], jump: 0, speed: 230, dist: 0, notes: 0, items: [], next: 1.8, t: 0, alive: true, stars: Array.from({ length: 40 }, () => [Math.random() * W, Math.random() * H, Math.random() * 1.5 + 0.3]), combo: 0, flash: 0 });
    const act = (k) => {
      if (!st?.alive) return;
      if (k === 'left' && st.lane > 0) st.lane--;
      else if (k === 'right' && st.lane < 2) st.lane++;
      else if ((k === 'up' || k === 'drop' || k === 'tap') && st.jump <= 0) st.jump = 0.62;
    };
    const spawn = () => {
      // a row: never three walls; sometimes a bill to jump; notes in free lanes
      const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const kinds = Math.random() < 0.35 ? ['wall', 'bill', 'note'] : Math.random() < 0.5 ? ['wall', 'note', 'none'] : ['bill', 'note', 'note'];
      lanes.forEach((ln, i) => { const k = kinds[i]; if (k !== 'none') st.items.push({ lane: ln, y: -40, k }); });
      st.next = Math.max(0.42, 1.15 - st.speed / 900) * (0.85 + Math.random() * 0.3);
    };
    const step = (dt) => {
      st.t += dt; st.speed = Math.min(720, 230 + st.t * 7);
      st.x += (LX[st.lane] - st.x) * Math.min(1, dt * 18);
      if (st.jump > 0) st.jump -= dt;
      st.dist += (st.speed * dt) / 10;
      st.next -= dt; if (st.next <= 0) spawn();
      const airborne = st.jump > 0.08 && st.jump < 0.56;
      for (const it of st.items) {
        it.y += st.speed * dt;
        if (it.hit || Math.abs(it.y - PY) > 26 || it.lane !== st.lane) continue;
        if (it.k === 'note') { it.hit = true; st.combo++; st.notes += 25 + Math.min(50, st.combo * 5); st.flash = 0.15; }
        else if (it.k === 'bill' && airborne) { it.hit = true; st.notes += 10; }
        else { st.alive = false; }
      }
      st.items = st.items.filter((it) => it.y < H + 60 && !(it.hit && it.k === 'note'));
      for (const s of st.stars) { s[1] += s[2] * st.speed * dt * 0.15; if (s[1] > H) { s[1] = 0; s[0] = Math.random() * W; } }
      if (st.flash > 0) st.flash -= dt;
    };
    const score = () => Math.floor(st.dist + st.notes);
    const draw = () => {
      g.fillStyle = '#0d0d14'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.5)'; for (const s of st.stars) g.fillRect(s[0], s[1], s[2], s[2] * 2);
      // road
      const road = g.createLinearGradient(0, 0, 0, H); road.addColorStop(0, '#15151f'); road.addColorStop(1, '#22121a');
      g.fillStyle = road; g.fillRect(14, 0, W - 28, H);
      g.strokeStyle = 'rgba(229,56,59,0.35)'; g.lineWidth = 3; g.setLineDash([26, 22]); g.lineDashOffset = -((st.t * st.speed) % 48);
      for (const x of [W / 3, (W * 2) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      g.setLineDash([]);
      for (const it of st.items) {
        const x = LX[it.lane], y = it.y;
        if (it.k === 'wall') { g.fillStyle = '#3a3f4a'; g.fillRect(x - 46, y - 30, 92, 60); g.fillStyle = '#4c5260'; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.fillRect(x - 44 + c * 30 + (r % 2) * 10, y - 28 + r * 20, 26, 16); }
        else if (it.k === 'bill') { g.fillStyle = '#b3121f'; g.fillRect(x - 38, y - 12, 76, 24); g.fillStyle = '#fff'; g.font = 'bold 15px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€ DEBT', x, y + 1); }
        else if (it.k === 'note' && !it.hit) { g.fillStyle = '#ffd166'; g.font = 'bold 30px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♪', x, y); }
      }
      // player: a headbanger with a red cap; lifts and grows a little while jumping
      const j = st.jump > 0 ? Math.sin(((0.62 - st.jump) / 0.62) * Math.PI) : 0, py = PY - j * 46, sc = 1 + j * 0.25;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(st.x, PY + 26, 20 * (1 - j * 0.4), 6, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.translate(st.x, py); g.scale(sc, sc);
      g.fillStyle = '#e8e8e8'; g.fillRect(-12, 0, 24, 22);
      g.fillStyle = '#f0c9a8'; g.beginPath(); g.arc(0, -10, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2a1d16'; g.beginPath(); g.moveTo(-13, -8); g.lineTo(-16, 18); g.lineTo(-8, 4); g.moveTo(13, -8); g.lineTo(16, 18); g.lineTo(8, 4); g.fill();
      g.fillStyle = '#e5383b'; g.fillRect(-14, -24, 28, 9); g.fillRect(-2, -18, 20, 4);
      g.fillStyle = '#111'; g.fillRect(-9, -13, 18, 5);
      g.restore();
      if (st.flash > 0) { g.fillStyle = `rgba(255,209,102,${st.flash})`; g.fillRect(0, 0, W, H); }
      g.fillStyle = '#fff'; g.font = 'bold 18px system-ui'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(score().toLocaleString(), 22, 12);
      g.textAlign = 'right'; g.fillStyle = '#ffd166'; g.font = 'bold 14px system-ui'; g.fillText(`${Math.round(st.speed / 7.2)} km/h`, W - 22, 15);
    };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      step(dt); draw();
      if (st.alive) raf = requestAnimationFrame(loop); else over();
    };
    const over = () => { cancelAnimationFrame(raf); ov.hidden = false; finish('runner', score(), st.t, 'Busted by the debts!'); };
    const start = () => { if (end.open) end.close(); st = reset(); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); cv.focus?.(); };
    const stop = () => { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; };
    swipe(cv, act);
    $$('[data-k]', panel).forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); act(b.dataset.k); }));
    $('[data-start]', panel).addEventListener('click', start);
    st = reset(); draw();
    return { start, stop, key: act, running: () => !!st?.alive && ov.hidden };
  })();

  // =====================================================================================
  // 🧱 DEBT BLOCKS — falling blocks, clear rows, level up every 8 rows
  // =====================================================================================
  const blocks = (() => {
    const panel = $('[data-game="blocks"]'), cv = $('canvas', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    const COLS = 10, ROWS = 20, C = 26, OX = 20, OY = 40;
    const SHAPES = { I: [[1, 1, 1, 1]], O: [[1, 1], [1, 1]], T: [[0, 1, 0], [1, 1, 1]], S: [[0, 1, 1], [1, 1, 0]], Z: [[1, 1, 0], [0, 1, 1]], J: [[1, 0, 0], [1, 1, 1]], L: [[0, 0, 1], [1, 1, 1]] };
    const COLOR = { I: '#5bc0eb', O: '#ffd166', T: '#b388eb', S: '#3fb69c', Z: '#e5383b', J: '#4b7bec', L: '#f08a4b' };
    let st = null, raf = 0, prev = 0, bag = [];
    const nextKind = () => { if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - 0.5); return bag.pop(); };
    const piece = (k) => ({ k, m: SHAPES[k].map((r) => r.slice()), x: 3 + (k === 'O' ? 1 : 0), y: -1 });
    const reset = () => { bag = []; const s = { grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)), score: 0, lines: 0, level: 1, t: 0, drop: 0, alive: true, next: nextKind(), clearing: null }; s.cur = piece(nextKind()); return s; };
    const fits = (m, x, y) => m.every((r, j) => r.every((v, i) => !v || (x + i >= 0 && x + i < COLS && y + j < ROWS && (y + j < 0 || !st.grid[y + j][x + i]))));
    const rotate = (m) => m[0].map((_, i) => m.map((r) => r[i]).reverse());
    const interval = () => Math.max(70, 800 - (st.level - 1) * 75);
    const lock = () => {
      const { m, x, y, k } = st.cur;
      m.forEach((r, j) => r.forEach((v, i) => { if (v) { if (y + j < 0) st.alive = false; else st.grid[y + j][x + i] = COLOR[k]; } }));
      const full = st.grid.map((r, j) => (r.every(Boolean) ? j : -1)).filter((j) => j >= 0);
      if (full.length) {
        st.grid = st.grid.filter((_, j) => !full.includes(j)); while (st.grid.length < ROWS) st.grid.unshift(Array(COLS).fill(null));
        st.score += [0, 100, 300, 500, 800][full.length] * st.level; st.lines += full.length; st.level = 1 + Math.floor(st.lines / 8);
        st.clearing = { n: full.length, t: 0.35 };
      }
      st.cur = piece(st.next); st.next = nextKind();
      if (!fits(st.cur.m, st.cur.x, st.cur.y)) st.alive = false;
    };
    const act = (k, o = {}) => {
      if (!st?.alive || !ov.hidden) return;
      const c = st.cur;
      if (k === 'left' && fits(c.m, c.x - 1, c.y)) c.x--;
      else if (k === 'right' && fits(c.m, c.x + 1, c.y)) c.x++;
      else if (k === 'up' || k === 'tap') { const r = rotate(c.m); for (const dx of [0, -1, 1, -2, 2]) if (fits(r, c.x + dx, c.y)) { c.m = r; c.x += dx; break; } }
      else if (k === 'down' && !o.fast) { if (fits(c.m, c.x, c.y + 1)) { c.y++; st.score += 1; st.drop = 0; } }
      else if (k === 'drop' || (k === 'down' && o.fast)) { let n = 0; while (fits(c.m, c.x, c.y + 1)) { c.y++; n++; } st.score += n * 2; lock(); }
    };
    const cell = (x, y, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(OX + x * C + 1, OY + y * C + 1, C - 2, C - 2); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(OX + x * C + 1, OY + y * C + 1, C - 2, 4); g.globalAlpha = 1; };
    const draw = () => {
      g.fillStyle = '#0d0d14'; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#15151f'; g.fillRect(OX, OY, COLS * C, ROWS * C);
      g.strokeStyle = 'rgba(255,255,255,0.04)'; for (let i = 1; i < COLS; i++) { g.beginPath(); g.moveTo(OX + i * C, OY); g.lineTo(OX + i * C, OY + ROWS * C); g.stroke(); }
      st.grid.forEach((r, y) => r.forEach((col, x) => col && cell(x, y, col)));
      const c = st.cur; let gy = c.y; while (fits(c.m, c.x, gy + 1)) gy++;
      c.m.forEach((r, j) => r.forEach((v, i) => { if (v && gy + j >= 0) cell(c.x + i, gy + j, COLOR[c.k], 0.18); }));
      c.m.forEach((r, j) => r.forEach((v, i) => { if (v && c.y + j >= 0) cell(c.x + i, c.y + j, COLOR[c.k]); }));
      g.fillStyle = '#fff'; g.font = 'bold 16px system-ui'; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(st.score.toLocaleString(), OX, 10); g.fillStyle = '#a3a3ad'; g.font = '12px system-ui'; g.fillText(`Lv ${st.level} · ${st.lines} rows`, OX + 110, 13);
      const nm = SHAPES[st.next]; nm.forEach((r, j) => r.forEach((v, i) => { if (v) { g.fillStyle = COLOR[st.next]; g.fillRect(cv.width - 66 + i * 11, 10 + j * 11, 10, 10); } }));
      if (st.clearing) { g.fillStyle = `rgba(255,209,102,${st.clearing.t})`; g.fillRect(OX, OY, COLS * C, ROWS * C); g.fillStyle = '#ffd166'; g.font = 'bold 28px system-ui'; g.textAlign = 'center'; g.fillText(['', 'Nice', 'Double!', 'Triple!', 'DEBT FREE!'][st.clearing.n], OX + (COLS * C) / 2, OY + 200); }
    };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now; st.t += dt;
      if (st.clearing) { st.clearing.t -= dt; if (st.clearing.t <= 0) st.clearing = null; }
      st.drop += dt * 1000; if (st.drop >= interval()) { st.drop = 0; if (fits(st.cur.m, st.cur.x, st.cur.y + 1)) st.cur.y++; else lock(); }
      draw();
      if (st.alive) raf = requestAnimationFrame(loop); else { cancelAnimationFrame(raf); ov.hidden = false; finish('blocks', st.score, st.t, 'The debts piled up!'); }
    };
    const start = () => { if (end.open) end.close(); st = reset(); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; };
    // touch: a horizontal drag moves one column per 26px; tap turns; a quick swipe down drops
    let dragX = 0, moved = false;
    cv.addEventListener('pointerdown', (e) => { dragX = e.clientX; moved = false; });
    cv.addEventListener('pointermove', (e) => { if (!(e.buttons & 1) || !st?.alive) return; const step = (C * cv.getBoundingClientRect().width) / cv.width; while (e.clientX - dragX > step) { act('right'); dragX += step; moved = true; } while (dragX - e.clientX > step) { act('left'); dragX -= step; moved = true; } });
    swipe(cv, (d, o) => { if (d === 'tap' && !moved) act('tap'); else if (d === 'down') act('down', { fast: true, ...o }); });
    $$('[data-k]', panel).forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); act(b.dataset.k === 'down' ? 'drop' : b.dataset.k); }));
    $('[data-start]', panel).addEventListener('click', start);
    st = reset(); draw();
    return { start, stop, key: (k) => act(k), running: () => !!st?.alive && ov.hidden };
  })();

  // =====================================================================================
  // 🧩 PIECE BY PIECE — swap tiles until the band photo is whole; three sizes
  // =====================================================================================
  const puzzle = (() => {
    const board = $('[data-board]'), stat = $('[data-stat]');
    let n = 3, order = [], sel = -1, moves = 0, t0 = 0, timer = 0, photo = 0, done = false;
    const BASE = { 3: 700, 4: 1800, 5: 3600 };
    const shuffle = () => { do { order = order.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); } while (order.every((v, i) => v === i)); };
    const render = () => {
      board.replaceChildren(); board.style.gridTemplateColumns = `repeat(${n}, 1fr)`; board.classList.toggle('done', done);
      order.forEach((v, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tile' + (i === sel ? ' sel' : '') + (v === i ? ' ok' : '');
        b.style.backgroundImage = `url(${PHOTOS[photo].img})`; b.style.backgroundSize = `${n * 100}% ${n * 100}%`;
        b.style.backgroundPosition = `${((v % n) / (n - 1)) * 100}% ${(Math.floor(v / n) / (n - 1)) * 100}%`;
        b.setAttribute('aria-label', `Tile ${i + 1}${v === i ? ', in place' : ''}`);
        b.addEventListener('click', () => tap(i)); board.append(b);
      });
    };
    const tick = () => { stat.textContent = done ? '' : `⏱ ${Math.floor((performance.now() - t0) / 1000)}s · ${moves} moves`; };
    const tap = (i) => {
      if (done) return;
      if (sel < 0) { sel = i; render(); return; }
      if (sel !== i) { [order[sel], order[i]] = [order[i], order[sel]]; moves++; }
      sel = -1; render(); tick();
      if (order.every((v, k) => v === k)) win();
    };
    const win = () => {
      done = true; clearInterval(timer); render();
      const secs = (performance.now() - t0) / 1000;
      const sc = Math.max(100, Math.round(BASE[n] - moves * 6 - secs * 3));
      stat.textContent = `✔ Solved in ${Math.round(secs)}s and ${moves} moves`;
      setTimeout(() => finish('puzzle', sc, secs, 'Photo complete!'), reduce ? 0 : 450);
    };
    const start = () => {
      if (end.open) end.close();
      done = false; sel = -1; moves = 0; order = Array.from({ length: n * n }, (_, i) => i); shuffle();
      photo = (store.get('puzzlePhoto', -1) + 1) % PHOTOS.length; store.set('puzzlePhoto', photo);
      t0 = performance.now(); clearInterval(timer); timer = setInterval(tick, 1000); render(); tick();
    };
    $$('[data-size]').forEach((b) => b.addEventListener('click', () => { n = Number(b.dataset.size); $$('[data-size]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); start(); }));
    return { start, stop: () => clearInterval(timer), key: () => {}, running: () => false };
  })();

  // ---------- tabs, keys, personal bests ----------
  const GAMES = { runner, blocks, puzzle };
  let current = runner;
  const updateBest = () => $$('[data-game]').forEach((p) => { const b = $('[data-best]', p); if (b) { const v = store.get(`best:${p.dataset.game}`, 0); b.textContent = v ? `Your best: ${v.toLocaleString()}` : 'Set your first score'; } });
  const show = (name) => {
    $$('[data-tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
    $$('[data-game]').forEach((p) => { p.hidden = p.dataset.game !== name; });
    Object.values(GAMES).forEach((gm) => gm !== GAMES[name] && gm.stop());
    current = GAMES[name]; if (name === 'puzzle') puzzle.start();
    sbLoad(name); try { history.replaceState(null, '', `#${name}`); } catch { /* */ }
  };
  $$('[data-tab]').forEach((t) => t.addEventListener('click', () => show(t.dataset.tab)));
  addEventListener('keydown', (e) => {
    if (end.open || /input|textarea/i.test(e.target.tagName)) return;
    const k = keyMap[e.code]; if (!k || !current.running()) return;
    e.preventDefault(); current.key(k);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) Object.values(GAMES).forEach((gm) => gm.running() && gm.stop()); });
  prize.show(); updateBest();
  show(['runner', 'blocks', 'puzzle'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'runner');
  window.__play = { prize, finish, GAMES }; // used by the automated test
})();
