/* Bleeding Debts 316 · Play: three original mini-games and a personal photo library.
   🐒 D.O.M.'s Climb (platformer) · 🏃 Riff Runner (endless runner) · 🧱 Debt Blocks (falling blocks).
   Finishing a level / reaching a stage wins a puzzle piece for that game. Each band photo needs 3 pieces from each
   game (9 in all); once complete you put it together (a tile-swap puzzle) and it joins your library as a wallpaper.
   Scores go to the weekly / all-time leaderboard (/api/games). The library is kept on this device. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('bd316play:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('bd316play:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const RED = '#e5383b', RED2 = '#b3121f', GOLD = '#ffd166', FONT = 'Nunito, system-ui, sans-serif';
  const DOM = new Image(); DOM.src = 'dom.svg';
  const GAMES_FOR_PIECES = ['platform', 'runner', 'blocks'];
  const ICON = { platform: '🐒', runner: '🏃', blocks: '🧱' };
  const NAMES = { platform: "D.O.M.'s Climb", runner: 'Riff Runner', blocks: 'Debt Blocks', puzzle: 'Library puzzles' };
  const PHOTOS = [1, 2, 3, 4, 5, 6].map((n, i) => ({ n, img: `img/p${n}.jpg`, wall: `img/wall${n}.jpg`, size: i < 2 ? 3 : i < 4 ? 4 : 5 }));

  const toast = (() => { const el = $('[data-toast]'); let t = 0; return (msg) => { el.textContent = msg; el.hidden = false; clearTimeout(t); t = setTimeout(() => { el.hidden = true; }, 2600); }; })();

  // ---------- library: pieces per game per photo ----------
  const lib = {
    data() { const d = store.get('library', null); return d && Array.isArray(d.photos) ? d : { photos: PHOTOS.map(() => ({ platform: 0, runner: 0, blocks: 0, done: false })) }; },
    save(d) { store.set('library', d); lib.show(); },
    total(d = lib.data()) { return d.photos.reduce((s, p) => s + p.platform + p.runner + p.blocks, 0); },
    award(game) { // one piece from this game, to the first photo that still needs one from it
      const d = lib.data(); const i = d.photos.findIndex((p) => !p.done && p[game] < 3);
      if (i < 0) return null;
      d.photos[i][game]++; lib.save(d); window.FanPass?.earn('piece');
      const p = d.photos[i], full = p.platform + p.runner + p.blocks === 9;
      toast(full ? `🧩 Photo ${i + 1} has all 9 pieces! Put it together in your library.` : `🧩 Piece won: Photo ${i + 1} · ${ICON[game]} ${p[game]}/3`);
      return i;
    },
    awardAny() { // the newer games give a piece to whichever slot of the next photo is emptiest
      const d = lib.data(); const p = d.photos.find((x) => !x.done && x.platform + x.runner + x.blocks < 9); if (!p) return null;
      return lib.award(GAMES_FOR_PIECES.filter((g) => p[g] < 3).sort((a, b) => p[a] - p[b])[0]);
    },
    show() {
      const d = lib.data();
      $('[data-pieces]').textContent = String(lib.total(d));
      const done = d.photos.filter((p) => p.done).length, name = store.get('name', '');
      $('[data-lib-name]').textContent = name ? `${name}'s library` : 'Your library';
      $('[data-lib-sum]').textContent = `${done} of ${PHOTOS.length} photos complete · ${lib.total(d)} of ${PHOTOS.length * 9} pieces`;
      const box = $('[data-collection]'); box.replaceChildren();
      d.photos.forEach((p, i) => {
        const card = document.createElement('div'); card.className = 'card' + (p.done ? ' done' : '');
        const img = document.createElement('img'); img.src = PHOTOS[i].img; img.alt = p.done ? `Band photo ${i + 1}` : ''; img.loading = 'lazy'; card.append(img);
        const g = document.createElement('div'); g.className = 'grid';
        // 9 slots: row 1 from the platformer, row 2 from the runner, row 3 from the blocks
        for (const game of GAMES_FOR_PIECES) for (let k = 0; k < 3; k++) { const c = document.createElement('i'); if (k < p[game]) c.className = 'have'; else c.textContent = ICON[game]; g.append(c); }
        card.append(g);
        const have = p.platform + p.runner + p.blocks;
        const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = p.done ? `Photo ${i + 1} · in your library` : `Photo ${i + 1} · ${have}/9 · ${PHOTOS[i].size}×${PHOTOS[i].size}`; card.append(lbl);
        if (p.done) { const a = document.createElement('a'); a.className = 'act'; a.href = PHOTOS[i].wall; a.download = `bleeding-debts-316-wallpaper-${i + 1}.jpg`; a.textContent = '⬇ Wallpaper'; card.append(a); }
        else if (have === 9) { const b = document.createElement('button'); b.type = 'button'; b.className = 'act build'; b.textContent = '🧩 Put it together'; b.addEventListener('click', () => puzzle.open(i)); card.append(b); }
        box.append(card);
      });
    },
  };

  // ---------- leaderboard ----------
  let sbGame = 'platform', sbMode = 'week', sbData = null;
  const sbRender = () => {
    const list = $('[data-sb-list]'); list.replaceChildren();
    $('[data-sb-game]').textContent = NAMES[sbGame];
    const rows = sbData?.[sbMode] ?? [];
    if (!rows.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = sbData ? 'No scores yet. Be the first!' : 'Leaderboard is offline right now.'; list.append(li); return; }
    for (const r of rows) { const li = document.createElement('li'); const n = document.createElement('span'); n.textContent = r.name; const b = document.createElement('b'); b.textContent = Number(r.score).toLocaleString(); li.append(n, b); list.append(li); }
  };
  const sbLoad = async (game) => { sbGame = game; sbData = null; sbRender(); try { const r = await fetch(`/api/games?game=${game}`); sbData = r.ok ? await r.json() : null; } catch { sbData = null; } sbRender(); };
  $$('[data-sb]').forEach((b) => b.addEventListener('click', () => { sbMode = b.dataset.sb; $$('[data-sb]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); sbRender(); }));

  // ---------- the door from a game to its song ----------
  // every game and every level carries the name of a band song: the end screen leads to the real one, in the visitor's language
  const SONGS = { 'Killer Maze': ['killer-maze', '#5fc3e4'], cornucopium: ['cornucopium', '#b79bff'], 'Gray Gatz Be': ['gray-gatz-be', '#ff8b3d'], 'InsurREXion (MANIA)': ['insurrexion-mania', '#3df0c0'] };
  const MUSIC = { en: 'music', fr: 'musique', ro: 'muzica', it: 'musica', es: 'musica', ar: 'musiqa', ru: 'muzyka', el: 'mousiki', de: 'musik', nl: 'muziek', pl: 'muzyka', hu: 'zene', bg: 'muzika', sr: 'muzika' }; // = src/i18n/routes.ts
  let song = null;
  const songDoor = () => {
    const a = $('[data-end-song]'), s = SONGS[song]; a.hidden = !s; if (!s) return;
    let lang = 'en'; try { lang = localStorage.getItem('bd316lang') || 'en'; } catch { /* private mode */ }
    if (!MUSIC[lang]) lang = 'en';
    a.href = `/${lang}/${MUSIC[lang]}/${s[0]}/`; a.style.setProperty('--hot', s[1]);
    $('img', a).src = `img/s-${s[0]}.webp`; $('[data-end-song-name]').textContent = song;
  };

  // ---------- end-of-game dialog ----------
  const end = $('[data-end]');
  let last = null;
  const finish = (game, score, seconds, title = 'Game over', pieces = 0) => {
    score = Math.max(0, Math.floor(score));
    window.Chip?.stop(); if (game !== 'puzzle') sfx('over'); setPlaying(false); if (seconds >= 3) window.FanPass?.earn('gamer');
    const bestKey = `best:${game}`, best = store.get(bestKey, 0), isBest = score > best;
    if (isBest) store.set(bestKey, score);
    last = { game, score, seconds };
    $('[data-end-title]').textContent = isBest && score > 0 ? '🔥 New personal best!' : title;
    $('[data-end-score]').textContent = score.toLocaleString();
    $('[data-end-best]').textContent = isBest ? '' : `(best ${best.toLocaleString()})`;
    if (game === 'puzzle') song = null; songDoor();
    const pw = $('[data-end-piece]'); pw.hidden = !pieces; pw.textContent = pieces > 1 ? `🧩 ${pieces} puzzle pieces won this run!` : '🧩 1 puzzle piece won this run!';
    $('[data-end-msg]').textContent = '';
    $('[data-end-fact]').textContent = FACTS[Math.floor(Math.random() * FACTS.length)];
    // a friendly word about supporting the band: on a personal best, or every third game (never every time)
    const ends = store.get('ends', 0) + 1; store.set('ends', ends);
    const sl = $('[data-end-support]'); sl.hidden = !(isBest || ends % 3 === 0);
    if (!sl.hidden) { const [txt, href, cta] = SUPPORT[ends % SUPPORT.length]; sl.replaceChildren(`${txt} `); const a = document.createElement('a'); a.href = href; a.textContent = cta; sl.append(a); }
    $('[data-name]').value = store.get('name', '');
    $('[data-submit]').disabled = score <= 0 || seconds < 3;
    try { end.showModal(); } catch { end.setAttribute('open', ''); }
    updateBest();
  };
  $('[data-submit]').addEventListener('click', async () => {
    if (!last) return;
    const name = $('[data-name]').value.trim(), msg = $('[data-end-msg]');
    if (name.length < 2) { msg.textContent = 'Pick a name (2+ characters).'; return; }
    store.set('name', name); lib.show(); msg.textContent = 'Saving…'; $('[data-submit]').disabled = true;
    try {
      const r = await fetch('/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...last, name }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { msg.textContent = d.error || 'Could not save the score.'; $('[data-submit]').disabled = false; return; }
      msg.textContent = d.rank ? `Saved! You are #${d.rank} this week.` : 'Saved!';
      sbData = d; sbGame = last.game; sbRender(); last = null;
    } catch { msg.textContent = 'Offline: the score was not saved.'; $('[data-submit]').disabled = false; }
  });
  $('[data-again]').addEventListener('click', () => { end.close(); current?.start(); });
  $('[data-share]').addEventListener('click', async () => {
    const sc = $('[data-end-score]').textContent, gm = NAMES[last?.game || sbGame] || 'Play';
    const text = `I scored ${sc} in ${gm} by Bleeding Debts 316 🤘 Can you beat me?`, url = `${location.origin}/play/`;
    try { if (navigator.share) await navigator.share({ title: 'Bleeding Debts 316 · Play', text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('[data-end-msg]').textContent = 'Copied: paste it to a friend!'; } } catch { /* closed */ }
  });

  // ---------- input helpers ----------
  const swipe = (el, on) => {
    let x0 = 0, y0 = 0, t0 = 0, active = false;
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); active = true; });
    el.addEventListener('pointerup', (e) => {
      if (!active) return; active = false;
      const dx = e.clientX - x0, dy = e.clientY - y0, ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 18 && ay < 18) return on('tap');
      if (ax > ay) on(dx > 0 ? 'right' : 'left'); else on(dy > 0 ? 'down' : 'up', { fast: performance.now() - t0 < 250 });
    });
  };
  const keyMap = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'drop', KeyE: 'special', KeyQ: 'special' };
  // ---------- the three playable heroes ----------
  const HEROES = {
    dom: { name: 'Mr. D.O.M.', perk: 'all-rounder' },
    dip: { name: 'D.I.P.', perk: 'jumps higher (high notes)' },
    rush: { name: 'RUSH', perk: 'runs faster (in the flow)' },
  };
  let hero = HEROES[store.get('hero', 'dom')] ? store.get('hero', 'dom') : 'dom';
  const sfx = (n) => window.Chip?.sfx(n);
  const music = (n) => { song = n; if (!window.Chip?.muted) window.Chip?.play(n); };
  // pixel heroes from sprites.js; frame = idle | run1 | run2 | jump
  const drawHero = (g, who, cx, fy, h, face = 1, frame = 'idle') => window.Sprites.drawHero(g, who, typeof frame === 'string' ? frame : 'idle', cx, fy, h, face);
  const runFrame = (t) => (Math.floor(t * 10) % 2 ? 'run1' : 'run2');
  // ★ each hero's special, charged by playing: D.I.P. Mic Blast (shockwave), RUSH Bass Drop (hits everything on screen),
  // Mr. D.O.M. Banana Barrage (bananas rain down)
  const SPECIALS = { dip: { name: 'Mic Blast', color: '#bfe3ff' }, rush: { name: 'Bass Drop', color: '#e5383b' }, dom: { name: 'Banana Barrage', color: '#ffd166' } };
  const drawMeter = (g, x, y, v, t) => {
    const full = v >= 1, sp = SPECIALS[hero];
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x - 2, y - 2, 104, 14);
    g.fillStyle = full ? sp.color : 'rgba(255,255,255,0.35)'; g.globalAlpha = full ? 0.75 + Math.sin(t * 10) * 0.25 : 1; g.fillRect(x, y, 100 * Math.min(1, v), 10); g.globalAlpha = 1;
    g.fillStyle = '#fff'; g.font = `900 9px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(full ? `★ ${sp.name}: press E / ★` : `★ ${sp.name}`, x + 3, y + 5.5);
  };
  // floating score numbers
  const pop = (list, x, y, text, color = '#fff') => list.push({ x, y, text, color, life: 0.8 });
  const stepPops = (list, dt) => { for (const p of list) { p.life -= dt; p.y -= 40 * dt; } return list.filter((p) => p.life > 0); };
  const drawPops = (g, list, ox = 0) => { for (const p of list) { g.globalAlpha = Math.min(1, p.life * 2); g.fillStyle = p.color; g.font = `900 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.text, p.x - ox, p.y); } g.globalAlpha = 1; };
  // the special's look: an expanding ring (Mic Blast), a red pulse (Bass Drop) or falling bananas (Banana Barrage)
  const drawSpecial = (g, sp, ox, W, H) => {
    if (!sp) return; const k = sp.t / sp.dur;
    if (sp.kind === 'dip') { g.strokeStyle = `rgba(191,227,255,${1 - k})`; g.lineWidth = 6; g.beginPath(); g.arc(sp.x - ox, sp.y, 20 + k * sp.r, 0, Math.PI * 2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(sp.x - ox, sp.y, 10 + k * sp.r * 0.7, 0, Math.PI * 2); g.stroke(); }
    if (sp.kind === 'rush') { g.fillStyle = `rgba(229,56,59,${0.35 * (1 - k)})`; g.fillRect(0, 0, W, H); g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - k)})`; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(sp.x - ox, sp.y, (k * 2 + i * 0.3) * 120, 0, Math.PI * 2); g.stroke(); } }
    if (sp.kind === 'dom') for (const b of sp.drops) window.Sprites.drawItem(g, 'banana', b.x - ox, b.y, 18);
  };

  // haptics follow the sound switch (no buzzing when muted)
  const buzz = (p) => { try { if (!window.Chip?.muted && navigator.vibrate) navigator.vibrate(p); } catch { /* */ } };
  // tiny particle helper
  const burst = (list, x, y, color, n = 8, speed = 90) => { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random()); list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.5 + Math.random() * 0.3, color }); } };
  const stepFx = (list, dt, grav = 300) => { for (const p of list) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += grav * dt; } return list.filter((p) => p.life > 0); };
  const drawFx = (g, list, ox = 0) => { for (const p of list) { g.globalAlpha = Math.min(1, p.life * 2); g.fillStyle = p.color; g.fillRect(Math.round(p.x - ox), Math.round(p.y), 3, 3); } g.globalAlpha = 1; };

  // =====================================================================================
  // 🐒 D.O.M.'S CLIMB — run, jump, stomp the debt collectors, reach the amp
  // =====================================================================================
  const platform = (() => {
    const panel = $('[data-game="platform"]'), cv = $('canvas', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    const W = cv.width, H = cv.height, T = 20;
    // # stone  = brick  ? bonus block  B banana  N note  E debt collector  ^ spikes  F the amp (finish)  P start
    const LEVELS = [
      [
        '                                                                                                            ',
        '                                                                                                            ',
        '                                                                                                            ',
        '                                                                                                            ',
        '                                     N                                                                      ',
        '                    B B B          =====                    N N                     B B B                   ',
        '                                                          ======                                          F ',
        '               ?=?                          B B                       =?=                  ==               F ',
        '                                           =====                                                         FF ',
        '      B B                  E                          E          E           E     ^^         E         FFF ',
        ' P                    ####           ####       ######          ####      #####  ######     #####     ###FFF',
        '############   ##########################   ##############   ###########   #####################   #########',
        '############   ##########################   ##############   ###########   #####################   #########',
        '############   ##########################   ##############   ###########   #####################   #########',
        '############   ##########################   ##############   ###########   #####################   #########',
      ],
      [
        '                                                                                                                        ',
        '                                                                                                                        ',
        '                                   N N N                                                                                ',
        '                                  =======                       B B B                  N                                ',
        '                     B B                                       =======               =====                           F  ',
        '                   =====                 ?                                                          B B B            F  ',
        '         ?=?                       E                  ==   ==            E                    =========             FF  ',
        '                          ==    ======        B B                     ======          ^^                           FFF  ',
        '                                             =====                                   ====                         FFFF  ',
        '   B B          E                  ^^              E        E                ^^           E      E     E       FFFFF   ',
        ' P          #######      ####    ######    ########    ##########    ###########     ##########################FFFFF   ',
        '##########   ############   ######    ######    ######          #####          ######                      ##########',
        '##########   ############   ######    ######    ######          #####          ######                      ##########',
        '##########   ############   ######    ######    ######          #####          ######                      ##########',
        '##########   ############   ######    ######    ######          #####          ######                      ##########',
      ],
      [
        '                                                                                                                                ',
        '                                                     N                                    N N                                   ',
        '                                     B B           =====                                 =====                                  ',
        '                          N        ======                       B B B                                                  F        ',
        '                        =====                 ==             ========            E                     B B             F        ',
        '              B B                                                              ======          ===    =====           FF        ',
        '            ======               ?=?                ==                                                               FFF        ',
        '     ?                   E                 ^^                 E     ^^                     ^^           E    E       FFFF        ',
        '                       =====             ====              ======  ====         ==       ======        ===========    FFFFF        ',
        '   B B       E                    E                                       E                                          FFFFF       ',
        ' P       ########    ####     ########       ######    ####      #########      ######     ####                ###########        ',
        '#######        ###########  ####     #########    ######    ##########     ####       ######  ##################           ####',
        '#######        ###########  ####     #########    ######    ##########     ####       ######  ##################           ####',
        '#######        ###########  ####     #########    ######    ##########     ####       ######  ##################           ####',
        '#######        ###########  ####     #########    ######    ##########     ####       ######  ##################           ####',
      ],
    ];
    const LEVEL_NAMES = ['Killer Maze', 'cornucopium', 'Gray Gatz Be'];
    const SKIES = [['#0b0b14', '#3a1220'], ['#0a1016', '#2a2410'], ['#08080c', '#14202a']];
    // parallax layers drawn once per level: far mountains (Carpathians), then village churches with domes and crosses
    const layer = (seed, draw) => { const c = document.createElement('canvas'); c.width = W * 2; c.height = H; draw(c.getContext('2d'), seed); return c; };
    const far = layer(1, (q) => { q.fillStyle = '#1a1420'; q.beginPath(); q.moveTo(0, H); for (let x = 0; x <= W * 2; x += 40) q.lineTo(x, 150 + Math.sin(x * 0.013) * 30 + Math.sin(x * 0.041) * 14); q.lineTo(W * 2, H); q.fill(); q.fillStyle = '#e8e8f0'; q.globalAlpha = 0.08; for (let x = 0; x <= W * 2; x += 40) { const y = 150 + Math.sin(x * 0.013) * 30 + Math.sin(x * 0.041) * 14; if (y < 140) q.fillRect(x - 6, y, 12, 4); } q.globalAlpha = 1; });
    const near = layer(2, (q) => {
      q.fillStyle = '#120a10';
      for (let i = 0; i < 9; i++) {
        const x = i * 108 + 20, w = 34 + (i % 3) * 8, h = 40 + (i * 13) % 30, base = H - 60;
        q.fillRect(x, base - h, w, h + 60); // walls
        if (i % 2 === 0) { // church: dome + cross
          q.beginPath(); q.arc(x + w / 2, base - h, w / 3, Math.PI, 0); q.fill();
          q.fillRect(x + w / 2 - 1, base - h - w / 3 - 12, 2, 12); q.fillRect(x + w / 2 - 5, base - h - w / 3 - 8, 10, 2);
          q.fillStyle = '#ffd166'; q.globalAlpha = 0.5; q.fillRect(x + w / 2 - 3, base - h + 10, 6, 9); q.globalAlpha = 1; q.fillStyle = '#120a10';
        } else { q.beginPath(); q.moveTo(x - 4, base - h); q.lineTo(x + w / 2, base - h - 18); q.lineTo(x + w + 4, base - h); q.fill(); q.fillStyle = '#ffd166'; q.globalAlpha = 0.35; q.fillRect(x + 6, base - h + 12, 5, 6); q.fillRect(x + w - 11, base - h + 12, 5, 6); q.globalAlpha = 1; q.fillStyle = '#120a10'; }
      }
    });
    let st = null, raf = 0, prev = 0; const keys = { left: false, right: false, up: false };
    const load = (n) => {
      const rows = LEVELS[n % LEVELS.length], round = Math.floor(n / LEVELS.length);
      const map = rows.map((r) => r.split('')), items = [], enemies = [];
      let px = 40, py = 200;
      map.forEach((r, y) => r.forEach((c, x) => {
        if (c === 'P') { px = x * T; py = y * T; r[x] = ' '; }
        else if (c === 'B' || c === 'N') { items.push({ x: x * T + T / 2, y: y * T + T / 2, k: c }); r[x] = ' '; }
        else if (c === 'E') { enemies.push({ x: x * T, y: y * T, vx: -(40 + round * 15), alive: true, say: (x * 7) % 5 }); r[x] = ' '; }
      }));
      // a hidden 316 in every level (only shows up when you get close)
      const secret = [[58, 3], [85, 1], [61, 1]][n % LEVELS.length]; items.push({ x: secret[0] * T + T / 2, y: secret[1] * T + T / 2, k: 'S' });
      const cup = [[38, 2], [63, 1], [46, 1]][n % LEVELS.length]; items.push({ x: cup[0] * T + T / 2, y: cup[1] * T + T / 2, k: 'C' }); // a founder's coffee
      return { map, w: rows[0].length * T, items, enemies, px, py };
    };
    const solid = (c) => c === '#' || c === '=' || c === '?' || c === 'x';
    const tileAt = (m, x, y) => (y < 0 ? ' ' : m[Math.floor(y / T)]?.[Math.floor(x / T)] ?? ' ');
    const reset = (keep) => {
      const level = keep ? keep.level : 0;
      const L = load(level);
      return { level, L, fx: [], pops: [], sp: keep ? keep.sp : 0, special: null, shield: keep ? keep.shield : false, qCount: 0, shake: 0, wasOn: true, x: L.px, y: L.py, vx: 0, vy: 0, on: false, coyote: 0, buffer: 0, face: 1, cam: 0, lives: keep ? keep.lives : 3,
        score: keep ? keep.score : 0, t: keep ? keep.t : 0, lt: 0, alive: true, pieces: keep ? keep.pieces : 0, hurt: 0, won: 0 };
    };
    const PW = 16, PH = 22;
    const collide = (s, axis) => {
      const m = s.L.map, l = s.x + 2, r = s.x + PW - 2, t = s.y, b = s.y + PH;
      if (axis === 'x') {
        if (s.vx > 0 && (solid(tileAt(m, r, t + 2)) || solid(tileAt(m, r, b - 2)))) { s.x = Math.floor(r / T) * T - PW + 1; s.vx = 0; }
        if (s.vx < 0 && (solid(tileAt(m, l, t + 2)) || solid(tileAt(m, l, b - 2)))) { s.x = (Math.floor(l / T) + 1) * T - 2; s.vx = 0; }
      } else {
        s.on = false;
        if (s.vy >= 0 && (solid(tileAt(m, l + 1, b)) || solid(tileAt(m, r - 1, b)))) { s.y = Math.floor(b / T) * T - PH; s.vy = 0; s.on = true; }
        if (s.vy < 0 && (solid(tileAt(m, l + 1, t)) || solid(tileAt(m, r - 1, t)))) {
          const tx = Math.floor((s.x + PW / 2) / T), ty = Math.floor(t / T);
          if (m[ty]?.[tx] === '?') { m[ty][tx] = 'x'; s.score += 50; s.sp = Math.min(1, s.sp + 0.15); sfx('coin'); burst(s.fx, tx * T + T / 2, ty * T, GOLD, 10); s.qCount++;
            if (s.qCount % 2 === 1 && !s.shield) s.L.items.push({ x: tx * T + T / 2, y: ty * T - T / 2, k: 'A', rise: 0.4 }); // an amp: one free hit
            else s.L.items.push({ x: tx * T + T / 2, y: ty * T - T / 2, k: 'B', pop: 0.5 }); }
          s.y = (ty + 1) * T; s.vy = 0;
        }
      }
    };
    const die = (pit = false) => {
      if (st.shield && !pit) { st.shield = false; st.hurt = 1.2; st.vy = -260; sfx('stomp'); buzz(30); burst(st.fx, st.x + PW / 2, st.y + PH / 2, '#9aa3ad', 16, 120); pop(st.pops, st.x + PW / 2, st.y - 10, 'AMP SHIELD!', '#bfe3ff'); return; }
      st.lives--; st.hurt = 1; sfx('hit'); buzz(60);
      if (st.lives <= 0) { st.alive = false; return; }
      const keep = { level: st.level, lives: st.lives, score: st.score, t: st.t, pieces: st.pieces, sp: st.sp };
      st = reset(keep); st.hurt = 1;
    };
    const step = (dt) => {
      const s = st; s.t += dt; s.lt += dt; if (s.hurt > 0) s.hurt -= dt;
      if (s.won) { s.won -= dt; if (s.won <= 0) { const keep = { level: s.level + 1, lives: Math.min(5, s.lives + 1), score: s.score, t: s.t, pieces: s.pieces, sp: s.sp, shield: s.shield }; st = reset(keep); music(LEVEL_NAMES[st.level % 3]); } return; }
      const acc = s.on ? 1400 : 900, max = hero === 'rush' ? 178 : 150;
      if (keys.left && !keys.right) { s.vx = Math.max(-max, s.vx - acc * dt); s.face = -1; }
      else if (keys.right && !keys.left) { s.vx = Math.min(max, s.vx + acc * dt); s.face = 1; }
      else s.vx *= s.on ? Math.pow(0.0005, dt) : Math.pow(0.2, dt);
      s.coyote = s.on ? 0.1 : s.coyote - dt; s.buffer -= dt;
      if (s.buffer > 0 && s.coyote > 0) { s.vy = hero === 'dip' ? -490 : -440; s.buffer = 0; s.coyote = 0; sfx('jump'); burst(s.fx, s.x + PW / 2, s.y + PH, '#6b6b75', 4, 30); }
      if (!keys.up && s.vy < -160) s.vy = -160; // let go early = smaller jump
      s.vy = Math.min(700, s.vy + 1350 * dt);
      s.x += s.vx * dt; collide(s, 'x'); s.x = Math.max(0, Math.min(s.L.w - PW, s.x));
      s.y += s.vy * dt; collide(s, 'y');
      if (s.y > H + 40) return die(true);
      const m = s.L.map;
      if (tileAt(m, s.x + PW / 2, s.y + PH - 2) === '^') return die();
      if (tileAt(m, s.x + PW / 2, s.y + PH / 2) === 'F') { s.won = 1.6; const bonus = Math.max(100, 800 - Math.floor(s.lt) * 8); s.score += 500 + bonus; s.pieces += lib.award('platform') == null ? 0 : 1; sfx('piece'); buzz([20, 40, 20]); burst(s.fx, s.x + PW / 2, s.y, GOLD, 24, 160); return; }
      for (const it of s.L.items) {
        if (it.pop) { it.pop -= dt; it.y -= 30 * dt; if (it.pop <= 0) it.got = true; continue; }
        if (it.rise > 0) { it.rise -= dt; it.y -= 40 * dt; }
        if (!it.got && Math.abs(it.x - (s.x + PW / 2)) < 14 && Math.abs(it.y - (s.y + PH / 2)) < 16) {
          it.got = true;
          if (it.k === 'A') { s.shield = true; s.score += 50; sfx('piece'); pop(s.pops, it.x, it.y - 10, 'AMP SHIELD', '#bfe3ff'); burst(s.fx, it.x, it.y, '#bfe3ff', 12, 90); }
          else if (it.k === 'C') { s.score += 150; sfx('secret'); burst(s.fx, it.x, it.y, '#d62839', 14, 90); toast('☕ A founder\'s coffee! Fans who buy the band a coffee on Ko-fi keep these games free. Thank you! +150'); }
          else if (it.k === 'S') { s.score += 316; sfx('secret'); secretFound(`☦ Hidden 316 found in ${LEVEL_NAMES[s.level % 3]}! "For God so loved the world…" (John 3:16)`); }
          else { s.score += it.k === 'N' ? 50 : 10; s.sp = Math.min(1, s.sp + 0.03); sfx('coin'); burst(s.fx, it.x, it.y, it.k === 'N' ? '#fff' : GOLD, 6, 60); pop(s.pops, it.x, it.y - 8, it.k === 'N' ? '+50' : '+10', it.k === 'N' ? '#fff' : GOLD); }
        }
      }
      for (const e of s.L.enemies) {
        if (!e.alive) continue;
        e.x += e.vx * dt;
        const ahead = e.vx > 0 ? e.x + 18 : e.x - 1;
        if (solid(tileAt(m, ahead, e.y + 8)) || !solid(tileAt(m, ahead, e.y + T + 4))) e.vx = -e.vx;
        if (Math.abs(e.x + 9 - (s.x + PW / 2)) < 16 && Math.abs(e.y + 10 - (s.y + PH / 2)) < 20) {
          if (s.vy > 60 && s.y + PH - e.y < 14) { e.alive = false; s.vy = -300; s.score += 100; s.sp = Math.min(1, s.sp + 0.2); sfx('stomp'); buzz(15); burst(s.fx, e.x + 9, e.y + 10, '#b5b5bd', 12, 110); s.shake = 0.15; pop(s.pops, e.x + 9, e.y - 6, '+100', GOLD); }
          else if (s.hurt <= 0) return die();
        }
      }
      s.cam += (Math.max(0, Math.min(s.L.w - W, s.x - W * 0.4)) - s.cam) * Math.min(1, dt * 6);
      if (s.on && !s.wasOn && s.vy === 0) burst(s.fx, s.x + PW / 2, s.y + PH, '#6b6b75', 5, 40);
      s.wasOn = s.on; s.fx = stepFx(s.fx, dt); s.pops = stepPops(s.pops, dt); if (s.shake > 0) s.shake -= dt;
      // the special in action
      const sp = s.special;
      if (sp) {
        sp.t += dt;
        const kill = (e) => { e.alive = false; s.score += 150; burst(s.fx, e.x + 9, e.y + 10, SPECIALS[hero].color, 14, 130); pop(s.pops, e.x + 9, e.y - 6, '+150', GOLD); };
        if (sp.kind === 'dip') for (const e of s.L.enemies) if (e.alive && Math.hypot(e.x + 9 - sp.x, e.y + 10 - sp.y) < 20 + (sp.t / sp.dur) * sp.r) kill(e);
        if (sp.kind === 'rush' && !sp.hit) { sp.hit = true; for (const e of s.L.enemies) if (e.alive && e.x > s.cam - 20 && e.x < s.cam + W + 20) kill(e); }
        if (sp.kind === 'dom') for (const b of sp.drops) { b.y += 320 * dt; for (const e of s.L.enemies) if (e.alive && Math.abs(b.x - (e.x + 9)) < 14 && Math.abs(b.y - (e.y + 10)) < 14) kill(e); }
        if (sp.t >= sp.dur) s.special = null;
      }
    };
    const special = () => {
      const s = st; if (!s?.alive || s.sp < 1 || s.special) return;
      s.sp = 0; s.shake = hero === 'rush' ? 0.5 : 0.2; sfx('secret'); buzz([30, 30, 60]);
      s.special = { kind: hero, t: 0, dur: hero === 'dom' ? 1.4 : 0.6, x: s.x + PW / 2, y: s.y + PH / 2, r: 170, drops: hero === 'dom' ? Array.from({ length: 14 }, (_, i) => ({ x: s.cam + 20 + i * (W - 40) / 13, y: -20 - (i % 4) * 30 })) : [] };
      pop(s.pops, s.x + PW / 2, s.y - 24, `★ ${SPECIALS[hero].name}!`, SPECIALS[hero].color);
    };
    const draw = () => {
      const s = st, cam = Math.round(s.cam), [c1, c2] = SKIES[s.level % 3];
      g.save(); if (s.shake > 0) g.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, c1); sky.addColorStop(1, c2); g.fillStyle = sky; g.fillRect(-4, -4, W + 8, H + 8);
      g.fillStyle = '#f4ecd0'; g.beginPath(); g.arc(W - 70 - cam * 0.02, 52, 18, 0, Math.PI * 2); g.fill(); g.fillStyle = c1; g.beginPath(); g.arc(W - 63 - cam * 0.02, 47, 16, 0, Math.PI * 2); g.fill(); // crescent moon
      g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 34; i++) g.fillRect(((i * 97 - cam * 0.05) % W + W) % W, (i * 53) % 130, (i % 5) ? 1 : 2, (i % 5) ? 1 : 2);
      const par = (img, f) => { const o = -((cam * f) % (W * 2)); g.drawImage(img, o, 0); g.drawImage(img, o + W * 2, 0); };
      par(far, 0.15); par(near, 0.4);
      const m = s.L.map, x0 = Math.floor(cam / T), x1 = x0 + Math.ceil(W / T) + 1;
      for (let y = 0; y < m.length; y++) for (let x = x0; x <= x1; x++) {
        const c = m[y][x], px = x * T - cam, py = y * T; if (!c || c === ' ') continue;
        const open = !m[y - 1] || m[y - 1][x] === ' ' || m[y - 1][x] === undefined;
        if (c === '#') {
          g.fillStyle = '#3b3f48'; g.fillRect(px, py, T, T); g.fillStyle = '#4b505b'; g.fillRect(px + 1 + (y % 2) * 5, py + 2, 12, 7); g.fillRect(px + 4 - (y % 2) * 3, py + 11, 13, 7);
          g.fillStyle = '#2a2d34'; g.fillRect(px, py + 9, T, 1);
          if (open) { g.fillStyle = '#5a6a3a'; g.fillRect(px, py, T, 3); g.fillStyle = '#7a8a4a'; g.fillRect(px + (x * 7) % 14, py, 3, 2); } // moss on top
        } else if (c === '=') {
          g.fillStyle = '#8a3032'; g.fillRect(px, py, T, T); g.fillStyle = '#a5413f'; g.fillRect(px + 1, py + 1, T - 2, 2); g.fillStyle = '#2a0d0f';
          g.fillRect(px, py + T / 2, T, 1); g.fillRect(px + (x % 2 ? 6 : 13), py, 1, T / 2); g.fillRect(px + (x % 2 ? 13 : 6), py + T / 2, 1, T / 2); g.fillRect(px, py + T - 1, T, 1);
        } else if (c === '?' || c === 'x') {
          const bump = c === '?' ? Math.round(Math.sin(s.t * 4 + x) * 1) : 0;
          g.fillStyle = c === '?' ? '#b8913a' : '#3a3a40'; g.fillRect(px, py + bump, T, T); g.fillStyle = c === '?' ? GOLD : '#5a5a63'; g.fillRect(px + 1, py + 1 + bump, T - 3, T - 3);
          if (c === '?') { g.fillStyle = '#000'; g.font = `900 9px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('316', px + T / 2 - 1, py + T / 2 + bump); }
        } else if (c === '^') { g.fillStyle = '#c9c9d1'; g.beginPath(); for (let k = 0; k < 2; k++) { g.moveTo(px + k * 10, py + T); g.lineTo(px + k * 10 + 5, py + 6); g.lineTo(px + k * 10 + 10, py + T); } g.fill(); g.fillStyle = RED; g.fillRect(px + 4, py + 6, 2, 2); g.fillRect(px + 14, py + 6, 2, 2); }
        else if (c === 'F') { // the amp stack: grille, gold piping, "316" badge on top
          g.fillStyle = '#0d0d10'; g.fillRect(px, py, T, T); g.fillStyle = '#26262c'; for (let k = 2; k < T - 2; k += 3) g.fillRect(px + 2, py + k, T - 4, 1);
          g.fillStyle = '#d4a937'; g.fillRect(px, py, T, 1); g.fillRect(px, py + T - 1, T, 1);
          if (open) { g.fillStyle = '#d4a937'; g.font = `900 8px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('316', px + T / 2, py + 6); }
        }
      }
      for (const it of s.L.items) {
        if (it.got) continue;
        if (it.k === 'S') { const near2 = Math.abs(it.x - (s.x + PW / 2)) < 70; if (!near2) continue; g.fillStyle = GOLD; g.font = `900 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.6 + Math.sin(s.t * 8) * 0.3; g.fillText('☦316', it.x - cam, it.y); g.globalAlpha = 1; continue; }
        if (it.k === 'A') { const ax = it.x - cam - 8, ay = it.y - 8 + Math.sin(s.t * 5) * 2; g.fillStyle = '#111'; g.fillRect(ax, ay, 16, 16); g.fillStyle = '#d4a937'; g.fillRect(ax, ay, 16, 2); g.fillStyle = '#3a3a40'; g.beginPath(); g.arc(ax + 8, ay + 9, 5, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(191,227,255,0.7)'; g.strokeRect(ax - 2, ay - 2, 20, 20); continue; }
        window.Sprites.drawItem(g, it.k === 'N' ? 'note' : it.k === 'C' ? 'coffee' : 'banana', it.x - cam, it.y + Math.sin(s.t * 4 + it.x) * 2, it.k === 'N' ? 18 : 16);
      }
      for (const e of s.L.enemies) { if (!e.alive) continue; const ex = e.x - cam;
        window.Sprites.drawCollector(g, Math.floor(s.t * 6 + e.x) % 2 ? 'a' : 'b', ex - 2, e.y - 2, 22, e.vx > 0 ? 1 : -1);
        if (Math.abs(ex - (s.x - cam)) < 110 && Math.floor(s.t / 2 + e.say) % 3 === 0) { const line = ['PAY UP!', 'INTEREST!', 'LATE FEE!', 'SIGN HERE!', 'YOUR DEBTS!'][e.say]; g.font = `900 9px ${FONT}`; const tw = g.measureText(line).width + 8; g.fillStyle = '#fff'; g.fillRect(ex + 9 - tw / 2, e.y - 22, tw, 12); g.fillRect(ex + 7, e.y - 10, 4, 3); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(line, ex + 9, e.y - 16); } }
      drawFx(g, s.fx, cam); drawSpecial(g, s.special, cam, W, H); drawPops(g, s.pops, cam);
      if (s.shield) { g.strokeStyle = `rgba(191,227,255,${0.5 + Math.sin(s.t * 8) * 0.3})`; g.lineWidth = 2; g.beginPath(); g.arc(s.x - cam + PW / 2, s.y + PH / 2 - 4, 22, 0, Math.PI * 2); g.stroke(); }
      if (!(s.hurt > 0 && Math.floor(s.t * 12) % 2)) {
        const frame = !s.on ? 'jump' : Math.abs(s.vx) > 20 ? runFrame(s.t) : 'idle';
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(Math.round(s.x - cam + 2), Math.round(s.y + PH - 1), PW - 4, 2);
        drawHero(g, hero, s.x - cam + PW / 2, s.y + PH, 36, s.face, frame);
      }
      g.restore();
      g.fillStyle = '#fff'; g.font = `900 15px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(s.score.toLocaleString(), 10, 8);
      g.textAlign = 'center'; g.fillText(`Level ${s.level + 1} · ${LEVEL_NAMES[s.level % 3]}`, W / 2, 8);
      g.textAlign = 'right'; g.fillText('❤'.repeat(Math.max(0, s.lives)), W - 10, 8);
      drawMeter(g, 10, H - 18, s.sp, s.t);
      if (s.lt < 2.2 && !s.won) { g.fillStyle = `rgba(255,255,255,${Math.min(1, 2.2 - s.lt)})`; g.font = `900 22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`🎵 ${LEVEL_NAMES[s.level % 3]}`, W / 2, H / 2 - 40); g.font = `800 12px ${FONT}`; g.fillText(`${HEROES[hero].name} vs the debt collectors`, W / 2, H / 2 - 14); }
      if (s.won) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🤘 Level clear!', W / 2, H / 2 - 12); g.fillStyle = GOLD; g.font = `900 16px ${FONT}`; g.fillText('🧩 Puzzle piece won', W / 2, H / 2 + 20); }
    };
    const loop = (now) => { const dt = Math.min(0.033, (now - prev) / 1000); prev = now; step(dt); if (st.alive) { draw(); raf = requestAnimationFrame(loop); } else { draw(); cancelAnimationFrame(raf); ov.hidden = false; finish('platform', st.score, st.t, 'The debt collectors got you!', st.pieces); } };
    const start = () => { if (end.open) end.close(); st = reset(null); music(LEVEL_NAMES[0]); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; };
    const press = (k, down) => { if (k === 'special') { if (down) special(); return; } if (k === 'drop') k = 'up'; if (!(k in keys)) return; if (k === 'up' && down && !keys.up && st?.alive) st.buffer = 0.12; keys[k] = down; };
    // left thumb: one d-pad zone, slide between ◀ and ▶ without lifting; right thumb: jump (hold for higher)
    const dpad = $('[data-dpad]', panel), dl = $('[data-k="left"]', panel), dr = $('[data-k="right"]', panel);
    const steer = (e) => { const r = dpad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; const L = x < 0.5, R = !L; press('left', L); press('right', R); dl.classList.toggle('on', L); dr.classList.toggle('on', R); };
    const release = () => { press('left', false); press('right', false); dl.classList.remove('on'); dr.classList.remove('on'); };
    dpad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { dpad.setPointerCapture(e.pointerId); } catch { /* */ } steer(e); });
    dpad.addEventListener('pointermove', (e) => { if (dpad.hasPointerCapture?.(e.pointerId)) steer(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => dpad.addEventListener(ev, release));
    $('[data-special]', panel)?.addEventListener('pointerdown', (e) => { e.preventDefault(); special(); });
    const jb = $('[data-k="up"]', panel);
    jb.addEventListener('pointerdown', (e) => { e.preventDefault(); jb.classList.add('on'); try { jb.setPointerCapture(e.pointerId); } catch { /* */ } press('up', true); buzz(8); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => jb.addEventListener(ev, () => { jb.classList.remove('on'); press('up', false); }));
    cv.addEventListener('pointerdown', () => { if (st?.alive) { st.buffer = 0.12; keys.up = true; setTimeout(() => { keys.up = false; }, 180); } });
    $('[data-start]', panel).addEventListener('click', start);
    st = reset(null); DOM.addEventListener('load', () => { if (!ov.hidden) return; draw(); }); draw();
    return { start, stop, key: (k, down = true) => press(k, down), hold: true, running: () => !!st?.alive && ov.hidden, release: () => { keys.left = false; keys.right = false; keys.up = false; }, held: () => keys.left || keys.right || keys.up };
  })();

  // =====================================================================================
  // 🏃 RIFF RUNNER — three lanes, jump the debt bills, dodge the walls, catch the notes
  // =====================================================================================
  const runner = (() => {
    const panel = $('[data-game="runner"]'), cv = $('canvas', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    const W = cv.width, H = cv.height, LX = [W / 6, W / 2, (W * 5) / 6], PY = H - 90;
    const STAGES = [700, 1800, 3200, 5000, 7500, 10500, 14000, 18000, 23000];
    const STAGE_NAMES = ['Warm-up', 'Killer Maze', 'cornucopium', 'Gray Gatz Be', 'InsurREXion', 'MANIA', 'Debt Free', 'Orthobro Mode', 'Encore', '316'];
    const BILLS = ['€ DEBT', 'INTEREST', 'LATE FEE', 'LOAN', 'TAXES'];
    let st = null, raf = 0, prev = 0;
    const JUMP = () => (hero === 'dip' ? 0.72 : 0.62);
    const reset = () => ({ sp: 0, special: null, magnet: 0, shield: false, pops: [], fx: [], shake: 0, lane: 1, x: LX[1], jump: 0, speed: 230, dist: 0, notes: 0, items: [], next: 1.8, t: 0, alive: true, stars: Array.from({ length: 40 }, () => [Math.random() * W, Math.random() * H, Math.random() * 1.5 + 0.3]), combo: 0, flash: 0, stage: 0, banner: 0, pieces: 0 });
    const act = (k) => {
      if (!st?.alive) return;
      if (k === 'left' && st.lane > 0) st.lane--;
      else if (k === 'right' && st.lane < 2) st.lane++;
      else if ((k === 'up' || k === 'drop' || k === 'tap') && st.jump <= 0) { st.jump = JUMP(); sfx('jump'); }
      else if (k === 'special' && st.sp >= 1 && !st.special) {
        st.sp = 0; st.shake = hero === 'rush' ? 0.5 : 0.2; sfx('secret'); buzz([30, 30, 60]);
        st.special = { kind: hero, t: 0, dur: hero === 'dom' ? 1.2 : 0.6, x: st.x, y: PY, r: 420, drops: hero === 'dom' ? [0, 1, 2].flatMap((ln) => [0, 1, 2].map((k2) => ({ x: LX[ln], y: -30 - k2 * 120 }))) : [] };
        pop(st.pops, st.x, PY - 50, `★ ${SPECIALS[hero].name}!`, SPECIALS[hero].color);
      }
    };
    const spawn = () => {
      const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const kinds = Math.random() < 0.35 ? ['wall', 'bill', 'note'] : Math.random() < 0.5 ? ['wall', 'note', 'none'] : ['bill', 'note', 'note'];
      lanes.forEach((ln, i) => { let k = kinds[i]; if (k === 'note' && Math.random() < 0.04) k = 'gold'; else if (k === 'note' && Math.random() < 0.05) k = Math.random() < 0.5 ? 'magnet' : 'amp'; if (k !== 'none') st.items.push({ lane: ln, y: -40, k, label: BILLS[Math.floor(Math.random() * BILLS.length)] }); });
      st.next = Math.max(0.42, 1.15 - st.speed / 900) * (0.85 + Math.random() * 0.3);
    };
    const score = () => Math.floor(st.dist + st.notes);
    const step = (dt) => {
      st.t += dt; st.speed = Math.min(720, 230 + st.t * 7);
      st.x += (LX[st.lane] - st.x) * Math.min(1, dt * (hero === 'rush' ? 26 : 18));
      if (st.jump > 0) st.jump -= dt;
      st.dist += (st.speed * dt) / 10;
      st.next -= dt; if (st.next <= 0) spawn();
      const airborne = st.jump > 0.08 && st.jump < JUMP() - 0.06;
      for (const it of st.items) {
        it.y += st.speed * dt;
        if (it.hit || Math.abs(it.y - PY) > 26 || it.lane !== st.lane) continue;
        if (it.k === 'note') { it.hit = true; st.combo++; const v = 25 + Math.min(50, st.combo * 5); st.notes += v; st.flash = 0.15; st.sp = Math.min(1, st.sp + 0.06); sfx('coin'); pop(st.pops, it.x ?? LX[it.lane], PY - 30, `+${v}`, GOLD); }
        else if (it.k === 'magnet') { it.hit = true; st.magnet = 7; sfx('piece'); pop(st.pops, LX[it.lane], PY - 30, '🧲 NOTE MAGNET', '#fff'); }
        else if (it.k === 'amp') { it.hit = true; st.shield = true; sfx('piece'); pop(st.pops, LX[it.lane], PY - 30, 'AMP SHIELD', '#bfe3ff'); }
        else if (it.k === 'gold') { it.hit = true; st.notes += 316; st.flash = 0.4; sfx('secret'); buzz([20, 40, 20]); secretFound('🍌 Golden cornucopium banana: +316!'); }
        else if (it.k === 'bill' && airborne) { it.hit = true; st.notes += 10; st.sp = Math.min(1, st.sp + 0.04); }
        else if (st.shield) { it.hit = true; it.gone = true; st.shield = false; st.shake = 0.3; sfx('stomp'); buzz(30); burst(st.fx, LX[it.lane], PY, '#9aa3ad', 18, 140); pop(st.pops, LX[it.lane], PY - 40, 'SMASHED!', '#bfe3ff'); }
        else { st.alive = false; sfx('hit'); buzz(80); }
      }
      // note magnet: notes in the other lanes fly to you
      if (st.magnet > 0) { st.magnet -= dt; for (const it of st.items) if (it.k === 'note' && !it.hit && it.y > PY - 220 && it.y < PY + 10) { it.lane = st.lane; } }
      // the special clears the road ahead
      const sp = st.special;
      if (sp) {
        sp.t += dt;
        const clear = (it) => { if (it.hit || it.k === 'note' || it.k === 'gold' || it.k === 'magnet' || it.k === 'amp') return; it.hit = true; it.gone = true; st.notes += 50; burst(st.fx, LX[it.lane], it.y, SPECIALS[hero].color, 12, 130); pop(st.pops, LX[it.lane], it.y, '+50', GOLD); };
        if (sp.kind === 'dip') for (const it of st.items) if (Math.hypot(LX[it.lane] - sp.x, it.y - sp.y) < 20 + (sp.t / sp.dur) * sp.r) clear(it);
        if (sp.kind === 'rush' && !sp.hit) { sp.hit = true; for (const it of st.items) if (it.y > -40 && it.y < H) clear(it); }
        if (sp.kind === 'dom') for (const b of sp.drops) { b.y += 600 * dt; for (const it of st.items) if (Math.abs(b.x - LX[it.lane]) < 30 && Math.abs(b.y - it.y) < 30) clear(it); }
        if (sp.t >= sp.dur) st.special = null;
      }
      st.fx = stepFx(st.fx, dt); st.pops = stepPops(st.pops, dt); if (st.shake > 0) st.shake -= dt;
      st.items = st.items.filter((it) => it.y < H + 60 && !it.gone && !(it.hit && (it.k === 'note' || it.k === 'gold' || it.k === 'magnet' || it.k === 'amp')));
      for (const s of st.stars) { s[1] += s[2] * st.speed * dt * 0.15; if (s[1] > H) { s[1] = 0; s[0] = Math.random() * W; } }
      if (st.flash > 0) st.flash -= dt; if (st.banner > 0) st.banner -= dt;
      // a new stage = a puzzle piece
      if (st.stage < STAGES.length && score() >= STAGES[st.stage]) { st.stage++; st.banner = 1.6; sfx('piece'); if (lib.award('runner') != null) st.pieces++; }
    };
    const draw = () => {
      g.fillStyle = '#060608'; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.5)'; for (const s of st.stars) g.fillRect(s[0], s[1], s[2], s[2] * 2);
      const road = g.createLinearGradient(0, 0, 0, H); road.addColorStop(0, '#111116'); road.addColorStop(1, '#2a0d12');
      g.fillStyle = road; g.fillRect(14, 0, W - 28, H);
      const off = (st.t * st.speed) % 40; g.fillStyle = 'rgba(255,255,255,0.035)';
      for (let y = -40; y < H + 40; y += 40) for (let x = 14; x < W - 14; x += 56) g.fillRect(x + ((y / 40) % 2 ? 28 : 0), y + off, 52, 36); // stone slabs
      g.fillStyle = '#1c1c22'; g.fillRect(0, 0, 14, H); g.fillRect(W - 14, 0, 14, H);
      for (let y = -80; y < H + 80; y += 160) { const ty = y + ((st.t * st.speed) % 160); for (const tx of [7, W - 7]) { const fl = 0.6 + Math.sin(st.t * 18 + ty) * 0.2; g.fillStyle = `rgba(255,140,40,${0.18 * fl})`; g.beginPath(); g.arc(tx, ty, 26, 0, Math.PI * 2); g.fill(); g.fillStyle = '#ffb347'; g.fillRect(tx - 2, ty - 5, 4, 6); g.fillStyle = '#6b6b75'; g.fillRect(tx - 1, ty + 1, 2, 7); } } // torches
      g.strokeStyle = 'rgba(229,56,59,0.4)'; g.lineWidth = 3; g.setLineDash([26, 22]); g.lineDashOffset = -((st.t * st.speed) % 48);
      for (const x of [W / 3, (W * 2) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      g.setLineDash([]);
      for (const it of st.items) {
        const x = LX[it.lane], y = it.y;
        if (it.k === 'wall') { g.fillStyle = '#3b3f48'; g.fillRect(x - 46, y - 30, 92, 60); g.fillStyle = '#4b505b'; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g.fillRect(x - 44 + c * 30 + (r % 2) * 10, y - 28 + r * 20, 26, 16); }
        else if (it.k === 'bill') { g.fillStyle = '#000'; g.fillRect(x - 40, y - 14, 80, 28); g.fillStyle = '#f2ecd8'; g.fillRect(x - 38, y - 12, 76, 24); g.fillStyle = RED2; g.fillRect(x - 38, y - 12, 76, 5); g.fillStyle = '#111'; g.font = `900 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.label, x, y + 3); }
        else if (it.k === 'gold' && !it.hit) { g.fillStyle = 'rgba(255,209,102,0.25)'; g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill(); window.Sprites.drawItem(g, 'gold', x, y, 36); g.fillStyle = GOLD; g.font = `900 10px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('316', x, y + 22); }
        else if (it.k === 'note' && !it.hit) { window.Sprites.drawItem(g, 'note', x, y + Math.sin(st.t * 6 + y) * 2, 32); }
        else if (it.k === 'magnet' && !it.hit) { g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill(); g.font = `900 26px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🧲', x, y); }
        else if (it.k === 'amp' && !it.hit) { g.fillStyle = '#111'; g.fillRect(x - 16, y - 16, 32, 32); g.fillStyle = '#d4a937'; g.fillRect(x - 16, y - 16, 32, 3); g.fillStyle = '#3a3a40'; g.beginPath(); g.arc(x, y + 2, 10, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(191,227,255,0.8)'; g.lineWidth = 2; g.strokeRect(x - 19, y - 19, 38, 38); }
      }
      const j = st.jump > 0 ? Math.sin(((JUMP() - st.jump) / JUMP()) * Math.PI) : 0, py = PY - j * 46, sc = 1 + j * 0.25;
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(st.x, PY + 26, 20 * (1 - j * 0.4), 6, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.translate(st.x, py); g.scale(sc, sc);
      drawHero(g, hero, 0, 26, 54, 1, st.jump > 0 ? 'jump' : runFrame(st.t * 1.4));
      g.restore();
      if (st.shield) { g.strokeStyle = `rgba(191,227,255,${0.5 + Math.sin(st.t * 8) * 0.3})`; g.lineWidth = 3; g.beginPath(); g.arc(st.x, PY, 34, 0, Math.PI * 2); g.stroke(); }
      if (st.magnet > 0) { g.strokeStyle = 'rgba(255,255,255,0.25)'; g.setLineDash([4, 6]); g.beginPath(); g.arc(st.x, PY, 60 + Math.sin(st.t * 6) * 6, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
      drawFx(g, st.fx); drawSpecial(g, st.special, 0, W, H); drawPops(g, st.pops);
      drawMeter(g, 22, H - 24, st.sp, st.t);
      if (st.flash > 0) { g.fillStyle = `rgba(255,209,102,${st.flash})`; g.fillRect(0, 0, W, H); }
      g.fillStyle = '#fff'; g.font = `900 18px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(score().toLocaleString(), 22, 12);
      g.textAlign = 'right'; g.fillStyle = GOLD; g.font = `900 13px ${FONT}`; g.fillText(`Stage ${st.stage + 1} · ${STAGE_NAMES[Math.min(st.stage, STAGE_NAMES.length - 1)]}`, W - 22, 15);
      if (st.banner > 0) { g.fillStyle = `rgba(0,0,0,${Math.min(0.6, st.banner)})`; g.fillRect(0, H / 2 - 40, W, 80); g.fillStyle = '#fff'; g.font = `900 26px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`Stage ${st.stage + 1}: ${STAGE_NAMES[Math.min(st.stage, STAGE_NAMES.length - 1)]}!`, W / 2, H / 2 - 10); g.fillStyle = GOLD; g.font = `900 15px ${FONT}`; g.fillText('🧩 Puzzle piece won', W / 2, H / 2 + 18); }
    };
    const loop = (now) => { const dt = Math.min(0.05, (now - prev) / 1000); prev = now; step(dt); draw(); if (st.alive) raf = requestAnimationFrame(loop); else { cancelAnimationFrame(raf); ov.hidden = false; finish('runner', score(), st.t, 'Busted by the debts!', st.pieces); } };
    const start = () => { if (end.open) end.close(); st = reset(); music('InsurREXion (MANIA)'); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; };
    let tapX = 0; cv.addEventListener('pointerdown', (e) => { const r = cv.getBoundingClientRect(); tapX = (e.clientX - r.left) / r.width; });
    swipe(cv, (d) => act(d === 'tap' ? (tapX < 0.33 ? 'left' : tapX > 0.67 ? 'right' : 'up') : d)); // tap a side to switch lane, the middle to jump; swipes work too
    $$('[data-k]', panel).forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); act(b.dataset.k); buzz(8); }));
    $('[data-start]', panel).addEventListener('click', start);
    st = reset(); DOM.addEventListener('load', () => { if (!ov.hidden) draw(); }); draw();
    return { start, stop, key: act, running: () => !!st?.alive && ov.hidden };
  })();

  // =====================================================================================
  // 🧱 DEBT BLOCKS — falling blocks, clear rows, level up every 8 rows
  // =====================================================================================
  const blocks = (() => {
    const panel = $('[data-game="blocks"]'), cv = $('canvas', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    const COLS = 10, ROWS = 20, C = 26, OX = 20, OY = 40;
    const SHAPES = { I: [[1, 1, 1, 1]], O: [[1, 1], [1, 1]], T: [[0, 1, 0], [1, 1, 1]], S: [[0, 1, 1], [1, 1, 0]], Z: [[1, 1, 0], [0, 1, 1]], J: [[1, 0, 0], [1, 1, 1]], L: [[0, 0, 1], [1, 1, 1]] };
    const COLOR = { I: '#ffffff', O: GOLD, T: RED, S: '#9aa3ad', Z: RED2, J: '#5c5f6b', L: '#d4a937' };
    let st = null, raf = 0, prev = 0, bag = [];
    const nextKind = () => { if (!bag.length) bag = Object.keys(SHAPES).sort(() => Math.random() - 0.5); return bag.pop(); };
    const piece = (k) => ({ k, m: SHAPES[k].map((r) => r.slice()), x: 3 + (k === 'O' ? 1 : 0), y: -1 });
    const reset = () => { bag = []; const s = { grid: Array.from({ length: ROWS }, () => Array(COLS).fill(null)), score: 0, lines: 0, level: 1, t: 0, drop: 0, alive: true, next: nextKind(), clearing: null, pieces: 0 }; s.cur = piece(nextKind()); return s; };
    const fits = (m, x, y) => m.every((r, j) => r.every((v, i) => !v || (x + i >= 0 && x + i < COLS && y + j < ROWS && (y + j < 0 || !st.grid[y + j][x + i]))));
    const rotate = (m) => m[0].map((_, i) => m.map((r) => r[i]).reverse());
    const interval = () => Math.max(70, 800 - (st.level - 1) * 75);
    const lock = () => {
      const { m, x, y, k } = st.cur;
      m.forEach((r, j) => r.forEach((v, i) => { if (v) { if (y + j < 0) st.alive = false; else st.grid[y + j][x + i] = COLOR[k]; } }));
      const full = st.grid.map((r, j) => (r.every(Boolean) ? j : -1)).filter((j) => j >= 0);
      if (full.length) {
        st.grid = st.grid.filter((_, j) => !full.includes(j)); while (st.grid.length < ROWS) st.grid.unshift(Array(COLS).fill(null));
        st.score += [0, 100, 300, 500, 800][full.length] * st.level; st.lines += full.length; sfx('line');
        if (!st.saw316 && String(st.score).includes('316')) { st.saw316 = true; st.score += 316; sfx('secret'); secretFound('☦ 316 in your score! Bonus +316.'); }
        const lv = 1 + Math.floor(st.lines / 8);
        if (lv > st.level) { st.level = lv; sfx('piece'); if (lib.award('blocks') != null) st.pieces++; st.clearing = { n: 5, t: 0.9 }; }
        else st.clearing = { n: full.length, t: 0.35 };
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
    const cell = (x, y, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(OX + x * C + 1, OY + y * C + 1, C - 2, C - 2); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(OX + x * C + 1, OY + y * C + C - 6, C - 2, 5); g.globalAlpha = 1; };
    const draw = () => {
      g.fillStyle = '#060608'; g.fillRect(0, 0, cv.width, cv.height);
      g.fillStyle = '#111116'; g.fillRect(OX, OY, COLS * C, ROWS * C);
      g.strokeStyle = 'rgba(255,255,255,0.04)'; for (let i = 1; i < COLS; i++) { g.beginPath(); g.moveTo(OX + i * C, OY); g.lineTo(OX + i * C, OY + ROWS * C); g.stroke(); }
      st.grid.forEach((r, y) => r.forEach((col, x) => col && cell(x, y, col)));
      const c = st.cur; let gy = c.y; while (fits(c.m, c.x, gy + 1)) gy++;
      c.m.forEach((r, j) => r.forEach((v, i) => { if (v && gy + j >= 0) cell(c.x + i, gy + j, COLOR[c.k], 0.18); }));
      c.m.forEach((r, j) => r.forEach((v, i) => { if (v && c.y + j >= 0) cell(c.x + i, c.y + j, COLOR[c.k]); }));
      g.fillStyle = '#fff'; g.font = `900 16px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillText(st.score.toLocaleString(), OX, 10); g.fillStyle = '#a7a7b0'; g.font = `700 12px ${FONT}`; g.fillText(`Level ${st.level} · ${st.lines} rows`, OX + 100, 13);
      const nm = SHAPES[st.next]; nm.forEach((r, j) => r.forEach((v, i) => { if (v) { g.fillStyle = COLOR[st.next]; g.fillRect(cv.width - 66 + i * 11, 10 + j * 11, 10, 10); } }));
      if (st.clearing) { g.fillStyle = `rgba(255,209,102,${Math.min(0.35, st.clearing.t)})`; g.fillRect(OX, OY, COLS * C, ROWS * C); g.fillStyle = '#fff'; g.font = `900 26px ${FONT}`; g.textAlign = 'center'; g.fillText(['', 'Nice', 'Double!', 'Triple!', 'DEBT FREE!', `Level ${st.level}! 🧩`][st.clearing.n], OX + (COLS * C) / 2, OY + 200); }
    };
    const loop = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now; st.t += dt;
      if (st.clearing) { st.clearing.t -= dt; if (st.clearing.t <= 0) st.clearing = null; }
      st.drop += dt * 1000; if (st.drop >= interval()) { st.drop = 0; if (fits(st.cur.m, st.cur.x, st.cur.y + 1)) st.cur.y++; else lock(); }
      draw();
      if (st.alive) raf = requestAnimationFrame(loop); else { cancelAnimationFrame(raf); ov.hidden = false; finish('blocks', st.score, st.t, 'The debts piled up!', st.pieces); }
    };
    const start = () => { if (end.open) end.close(); st = reset(); music('cornucopium'); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; };
    let dragX = 0, moved = false;
    cv.addEventListener('pointerdown', (e) => { dragX = e.clientX; moved = false; });
    cv.addEventListener('pointermove', (e) => { if (!(e.buttons & 1) || !st?.alive) return; const rr = cv.getBoundingClientRect(), stepPx = C * Math.min(rr.width / cv.width, rr.height / cv.height); while (e.clientX - dragX > stepPx) { act('right'); dragX += stepPx; moved = true; } while (dragX - e.clientX > stepPx) { act('left'); dragX -= stepPx; moved = true; } });
    swipe(cv, (d, o) => { if (d === 'tap' && !moved) act('tap'); else if (d === 'down') act('down', { fast: true, ...o }); });
    $$('[data-k]', panel).forEach((b) => {
      let rep = 0, first = 0; const k = b.dataset.k;
      const stopRep = () => { clearTimeout(first); clearInterval(rep); b.classList.remove('on'); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault(); b.classList.add('on'); buzz(6);
        if (k === 'down') { act('drop'); return; }
        act(k); if (k === 'up') return; // turning does not repeat
        first = setTimeout(() => { rep = setInterval(() => act(k), 70); }, 220); // hold to keep sliding
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => b.addEventListener(ev, stopRep)); addEventListener('play:release', stopRep);
    });
    $('[data-start]', panel).addEventListener('click', start);
    st = reset(); draw();
    return { start, stop, key: (k) => act(k), running: () => !!st?.alive && ov.hidden };
  })();

  // =====================================================================================
  // 🖼️ LIBRARY PUZZLE — put a completed photo together (tile swap); 3×3, 4×4, then 5×5
  // =====================================================================================
  const puzzle = (() => {
    const box = $('[data-assemble]'), board = $('[data-board]'), stat = $('[data-stat]');
    let n = 3, order = [], sel = -1, moves = 0, t0 = 0, timer = 0, photo = 0, done = false;
    const BASE = { 3: 700, 4: 1800, 5: 3600 };
    const render = () => {
      board.replaceChildren(); board.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
      order.forEach((v, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'tile' + (i === sel ? ' sel' : '');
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
      done = true; clearInterval(timer);
      const secs = (performance.now() - t0) / 1000, sc = Math.max(100, Math.round(BASE[n] - moves * 6 - secs * 3));
      const d = lib.data(); d.photos[photo].done = true; lib.save(d); window.FanPass?.earn('photo');
      stat.textContent = `✔ Photo ${photo + 1} is in your library!`;
      setTimeout(() => { box.hidden = true; finish('puzzle', sc, secs, `📸 Photo ${photo + 1} complete!`); }, reduce ? 0 : 500);
    };
    const open = (i) => {
      photo = i; n = PHOTOS[i].size; done = false; sel = -1; moves = 0;
      order = Array.from({ length: n * n }, (_, k) => k);
      do { order = order.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); } while (order.every((v, k) => v === k));
      $('[data-asm-title]').textContent = `Put photo ${i + 1} together (${n}×${n})`;
      box.hidden = false; t0 = performance.now(); clearInterval(timer); timer = setInterval(tick, 1000); render(); tick();
      box.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    };
    $('[data-asm-close]').addEventListener('click', () => { box.hidden = true; clearInterval(timer); });
    return { open, start: () => {}, stop: () => clearInterval(timer), key: () => {}, running: () => false };
  })();

  // ---------- easter eggs ----------
  const FACTS = [
    'Mr. D.O.M. tip: every level hides a 316. Look up high.',
    'Bleeding Debts 316 = two Orthobros, one microphone, a lot of riffs.',
    'Fun fact: the debt collectors in D.O.M.\'s Climb have never been paid. Not once.',
    'Golden bananas in Riff Runner are worth 316. Mr. D.O.M. checked.',
    'Each level is named after a Bleeding Debts 316 song. Find them all on the Music page.',
    'Type 316 on your keyboard on this page. Just saying.',
    'RUSH runs faster, D.I.P. jumps higher, Mr. D.O.M. does a bit of everything.',
    'Debts are heavy. Grace is free. (John 3:16)',
  ];
  const SUPPORT = [
    ['🎮 These games are free, made by two guys after their day jobs.', '/en/#support', '☕ Buy the band a coffee and join the Hall of Founders →'],
    ['✉️ New levels and new songs land in the newsletter first.', '/en/#newsletter', 'Get them first →'],
    ['🖤 Every share helps an independent band more than you think.', '/en/#support', 'Ways to support →'],
  ];
  const found = new Set(store.get('secrets', []));
  const secretFound = (msg) => { toast(msg); window.FanPass?.earn('secret'); found.add(msg.slice(0, 24)); store.set('secrets', [...found]); };
  let typed = '';
  addEventListener('keydown', (e) => {
    if (/input|textarea/i.test(e.target.tagName) || e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-8);
    if (typed.endsWith('316')) { sfx('secret'); secretFound('☦ "For God so loved the world that He gave His only Son…" John 3:16. Secret found!'); document.body.classList.add('gold'); setTimeout(() => document.body.classList.remove('gold'), 4000); }
    else if (typed.endsWith('dom')) { sfx('coin'); toast(['Mr. D.O.M.: "Why did the debt collector bring a ladder? To reach your high notes."', 'Mr. D.O.M.: "I asked for a raise. They gave me a banana."', 'Mr. D.O.M.: "Interest rates? I am only interested in riffs."'][Math.floor(Math.random() * 3)]); }
    else if (typed.endsWith('rex')) { sfx('secret'); secretFound('🦖 InsurREXion unlocked: ROAR! (now go stomp some debts)'); }
  });

  // ---------- hero picker and sound ----------
  // the three heroes on every start screen; the chosen one jumps
  function paintLineups() { $$('[data-lineup]').forEach((c) => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); ['dip', 'dom', 'rush'].forEach((w, i) => drawHero(g, w, c.width / 2 + (i - 1) * 38, c.height - 2, 44, i === 2 ? -1 : 1, w === hero ? 'jump' : 'idle')); }); }
  const pickHero = (k) => { hero = k; store.set('hero', k); paintLineups(); $$('[data-hero]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hero === k))); $('[data-hero-perk]').textContent = `${HEROES[k].name}: ${HEROES[k].perk}`; };
  $$('[data-hero]').forEach((b) => {
    const c = $('canvas', b), g = c.getContext('2d'); const paint = () => { g.clearRect(0, 0, c.width, c.height); drawHero(g, b.dataset.hero, c.width / 2, c.height - 2, c.height - 4); };
    paint(); DOM.addEventListener('load', paint);
    b.addEventListener('click', () => { pickHero(b.dataset.hero); sfx('coin'); });
  });
  pickHero(hero);
  const muteBtn = $('[data-mute]');
  const showMute = () => { const m = window.Chip?.muted ?? true; muteBtn.textContent = m ? '🔇' : '🔊'; muteBtn.setAttribute('aria-pressed', String(!m)); muteBtn.setAttribute('aria-label', m ? 'Sound off. Turn 8-bit music on' : 'Sound on. Turn music off'); };
  muteBtn.addEventListener('click', () => { if (!window.Chip) return; window.Chip.setMuted(!window.Chip.muted); if (window.Chip.muted) window.Chip.stop(); showMute(); });
  showMute();

  // ---------- phone play mode: the game fills the screen while it runs ----------
  function setPlaying(on) {
    if (!matchMedia('(pointer: coarse)').matches) { if (on) requestAnimationFrame(() => document.querySelector('.panel:not([hidden]) .stage')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); return; } // desktop: bring the game into view
    document.body.classList.toggle('playing', on); $('[data-exit]').hidden = !on;
    if (on) requestAnimationFrame(() => scrollTo({ top: 0, behavior: 'instant' }));
  }
  $$('[data-start]').forEach((b) => b.addEventListener('click', () => setPlaying(true)));
  $('[data-again]').addEventListener('click', () => setPlaying(true));
  $('[data-exit]').addEventListener('click', () => { current.stop(); window.Chip?.stop(); setPlaying(false); });

  // ---------- tabs, keys, personal bests ----------
  const GAMES = { platform, runner, blocks, library: puzzle };
  let current = platform;
  const updateBest = () => $$('[data-game]').forEach((p) => { const b = $('[data-best]', p); if (b) { const v = store.get(`best:${p.dataset.game}`, 0); b.textContent = v ? `Your best: ${v.toLocaleString()}` : 'Set your first score'; } });
  const show = (name) => {
    $$('[data-tab]').forEach((t) => { const on = t.dataset.tab === name; t.setAttribute('aria-selected', String(on)); const row = t.parentElement; if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: t.offsetLeft - row.offsetLeft - 16, behavior: reduce ? 'auto' : 'smooth' }); });
    $$('[data-game]').forEach((p) => { p.hidden = p.dataset.game !== name; });
    Object.values(GAMES).forEach((gm) => gm !== GAMES[name] && gm.stop()); window.Chip?.stop();
    current = GAMES[name];
    $('.scores').hidden = name === 'pet'; // the pet has no leaderboard
    if (name !== 'pet') sbLoad(name === 'library' ? 'puzzle' : name);
    try { history.replaceState(null, '', `#${name}`); } catch { /* */ }
  };
  $$('[data-tab]').forEach((t) => t.addEventListener('click', () => { if (GAMES[t.dataset.tab]) show(t.dataset.tab); }));
  $('[data-open-library]').addEventListener('click', () => show('library'));
  addEventListener('keydown', (e) => {
    if (end.open || /input|textarea/i.test(e.target.tagName)) return;
    const k = keyMap[e.code]; if (!k || !current.running()) return;
    e.preventDefault(); if (e.repeat && !current.hold) return; current.key(k, true);
  });
  addEventListener('keyup', (e) => { const k = keyMap[e.code]; if (k && current.hold) current.key(k, false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) Object.values(GAMES).forEach((gm) => gm.running() && gm.stop()); });

  // ---------- 🛡️ controls stabiliser: no stuck buttons, no drifting heroes ----------
  // A control "drifts" when its release never arrives: the finger slides off, a call or notification interrupts, the
  // phone rotates, a long-press opens a menu, or the window loses focus. Every one of those releases all controls now,
  // and a watchdog frees any control that is held while no key and no finger is actually down.
  const heldKeys = new Set(), touches = new Set();
  const stab = { releases: 0, stuck: 0 };
  addEventListener('keydown', (e) => heldKeys.add(e.code), true);
  addEventListener('keyup', (e) => heldKeys.delete(e.code), true);
  addEventListener('pointerdown', (e) => touches.add(e.pointerId), true);
  ['pointerup', 'pointercancel'].forEach((ev) => addEventListener(ev, (e) => touches.delete(e.pointerId), true));
  const releaseAll = () => {
    heldKeys.clear(); touches.clear(); stab.releases++;
    Object.values(GAMES).forEach((gm) => { try { gm.release?.(); } catch { /* keep going */ } });
    $$('.pad .on, .dpad .on').forEach((b) => b.classList.remove('on'));
    dispatchEvent(new CustomEvent('play:release'));
  };
  addEventListener('blur', releaseAll);
  addEventListener('pagehide', releaseAll);
  addEventListener('orientationchange', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
  $('.wrap').addEventListener('contextmenu', (e) => { if (e.target.closest('.panel')) { e.preventDefault(); releaseAll(); } }); // long-press menu
  setInterval(() => {
    if (!current?.running?.() || !current.held?.()) return;
    if (heldKeys.size === 0 && touches.size === 0) { stab.stuck++; releaseAll(); }
  }, 250);
  window.__stab = stab; // read by the self-healing reporter and the tests
  lib.show(); updateBest();
  const startHash = location.hash.slice(1);
  show(Object.keys(GAMES).includes(startHash) ? startHash : 'platform');
  window.__play = { lib, finish, GAMES, puzzle, pickHero, get hero() { return hero; } }; // used by the automated test
  // kit for the newer games (games2.js): same sound, pieces, scores, heroes and phone play mode
  window.PlayKit = {
    $, $$, store, lib, finish, sfx, music, buzz, burst, stepFx, drawFx, drawHero, runFrame, toast, swipe, secretFound, end, SPECIALS, drawMeter, pop, stepPops, drawPops, drawSpecial,
    RED, RED2, GOLD, FONT, get hero() { return hero; },
    register(name, game, label) {
      GAMES[name] = game; NAMES[name] = label;
      updateBest(); if (startHash === name) show(name); // tabs and Play buttons are already wired above
    },
  };
})();
