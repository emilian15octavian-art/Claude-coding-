/* Bleeding Debts 316 · more /play/ games, built on the shared kit from games.js (window.PlayKit):
   🥁 Rhythm 316 (hit the notes of the band's 8-bit themes) · 🎸 Riff Squadron (shoot the diving swarm of bills)
   🍌 Banana Slinger (fling bananas at towers of debt crates) · 👊 Debt Brawl (street brawler as D.I.P., RUSH or D.O.M.)
   🐵 Pet D.O.M. (feed, play, wash and tuck in Mr. D.O.M.; he grows while you play the other games).
   All original designs. Each one wins puzzle pieces for the library and sends scores to the weekly leaderboard. */
(() => {
  const K = window.PlayKit; if (!K) return;
  const { $, $$, store, lib, finish, sfx, music, buzz, burst, stepFx, drawFx, drawHero, runFrame, toast, swipe, end, RED, RED2, GOLD, FONT } = K;
  const S = window.Sprites;
  const text = (g, s, x, y, size = 16, color = '#fff', align = 'center', weight = 900) => { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const piece = () => { if (lib.awardAny() != null) { sfx('piece'); buzz([20, 40, 20]); return 1; } return 0; };
  // a game skeleton: canvas, overlay, start/stop, loop
  const make = (name, { reset, step, draw, done }) => {
    const panel = $(`[data-game="${name}"]`), cv = $('canvas[data-canvas]', panel), g = cv.getContext('2d'), ov = $('[data-overlay]', panel);
    let st = null, raf = 0, prev = 0;
    const loop = (now) => {
      const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
      step(st, dt); draw(g, st, cv);
      if (st.alive) raf = requestAnimationFrame(loop);
      else { cancelAnimationFrame(raf); ov.hidden = false; done(st); }
    };
    const api = {
      panel, cv, g, ov, get st() { return st; },
      start(opts) { if (end.open) end.close(); st = reset(opts); ov.hidden = true; prev = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); },
      stop() { cancelAnimationFrame(raf); if (st) st.alive = false; ov.hidden = false; },
      running: () => !!st?.alive && ov.hidden,
    };
    st = reset({}); st.alive = false; draw(g, st, cv);
    return api;
  };

  // =====================================================================================
  // 🥁 RHYTHM 316 — four lanes, the notes of the band's 8-bit themes, hit them on the line
  // =====================================================================================
  {
    const W = 360, H = 560, LANES = 4, LW = W / LANES, HIT = H - 90, SPEED = 300; // px per second
    const KEYS = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
    const COLORS = [RED, GOLD, '#f2f2f2', '#9aa3ad'];
    let song = store.get('rhythm:song', 'Killer Maze');
    const buildChart = (name) => {
      const c = window.Chip?.chart(name); if (!c) return { notes: [], len: 0, sp: 0.1 };
      const notes = [], LOOPS = 3, N = c.lead.length;
      for (let loop = 0; loop < LOOPS; loop++) c.lead.forEach((n, i) => {
        if (n === '.' || n === '-') return;
        if (loop === 0 && i % 2) return; // first pass is easier
        const lane = (n.charCodeAt(0) + Number(n.slice(-1))) % LANES;
        notes.push({ t: (loop * N + i) * c.sp, lane, hit: false, miss: false });
      });
      return { notes, len: LOOPS * N * c.sp + 1.5, sp: c.sp };
    };
    const game = make('rhythm', {
      reset: () => ({ alive: true, score: 0, combo: 0, best: 0, hits: 0, perfect: 0, total: 0, t: -1, flash: [0, 0, 0, 0], judge: '', jt: 0, chart: buildChart(song), started: false, fx: [] }),
      step: (s, dt) => {
        if (!s.started) { s.started = true; window.Chip?.stop(); window.Chip?.play(song); } // fresh start: the notes follow the music's own clock
        const c = window.Chip?.clock(); s.t = c ? c.now - c.start : s.t + dt;
        for (const n of s.chart.notes) if (!n.hit && !n.miss && s.t - n.t > 0.16) { n.miss = true; s.combo = 0; s.judge = 'MISS'; s.jt = 0.4; }
        s.flash = s.flash.map((f) => Math.max(0, f - dt * 4)); s.jt -= dt; s.fx = stepFx(s.fx, dt, 200);
        if (s.t > s.chart.len) s.alive = false;
      },
      draw: (g, s) => {
        const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0b0b10'); bg.addColorStop(1, '#2a0d12'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
        for (let i = 0; i < LANES; i++) { g.fillStyle = `rgba(255,255,255,${0.03 + s.flash[i] * 0.2})`; g.fillRect(i * LW + 2, 0, LW - 4, H); }
        g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(0, HIT, W, 3);
        for (let i = 0; i < LANES; i++) { g.strokeStyle = COLORS[i]; g.lineWidth = 3; g.beginPath(); g.arc(i * LW + LW / 2, HIT + 1, 22, 0, Math.PI * 2); g.stroke(); text(g, ['D', 'F', 'J', 'K'][i], i * LW + LW / 2, HIT + 44, 12, '#a7a7b0'); }
        for (const n of s.chart.notes) {
          if (n.hit) continue; const y = HIT - (n.t - s.t) * SPEED; if (y < -30 || y > H + 30) continue;
          g.globalAlpha = n.miss ? 0.25 : 1; g.fillStyle = COLORS[n.lane]; g.beginPath(); g.arc(n.lane * LW + LW / 2, y, 18, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#000'; g.beginPath(); g.arc(n.lane * LW + LW / 2, y, 7, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
        }
        drawFx(g, s.fx);
        text(g, s.score.toLocaleString(), 12, 22, 18, '#fff', 'left'); text(g, `🎵 ${song}`, W - 12, 22, 12, GOLD, 'right');
        if (s.combo > 2) text(g, `${s.combo} combo`, W / 2, 60, 18, GOLD);
        if (s.jt > 0) text(g, s.judge, W / 2, HIT - 60, 26, s.judge === 'PERFECT' ? GOLD : s.judge === 'MISS' ? '#9aa3ad' : '#fff');
      },
      done: (s) => {
        window.Chip?.stop();
        const acc = s.total ? Math.round((s.hits / s.total) * 100) : 0;
        let pieces = 0; if (acc >= 70) pieces = piece();
        finish('rhythm', s.score, Math.max(3, s.t), acc >= 90 ? `🔥 ${acc}% on ${song}!` : `${acc}% accuracy on ${song}`, pieces);
      },
    });
    const tap = (lane) => {
      const s = game.st; if (!game.running()) return;
      s.flash[lane] = 1; let bestN = null, bestD = 1;
      for (const n of s.chart.notes) { if (n.hit || n.miss || n.lane !== lane) continue; const d = Math.abs(n.t - s.t); if (d < bestD) { bestD = d; bestN = n; } }
      if (bestN && bestD < 0.15) {
        bestN.hit = true; s.hits++; s.combo++; s.best = Math.max(s.best, s.combo);
        const perfect = bestD < 0.07; s.judge = perfect ? 'PERFECT' : 'GOOD'; s.jt = 0.4; if (perfect) s.perfect++;
        s.score += (perfect ? 100 : 50) + Math.min(50, s.combo * 2);
        burst(s.fx, lane * LW + LW / 2, HIT, COLORS[lane], 8, 80);
      } else { s.combo = 0; }
    };
    // count every note as it reaches the line, so accuracy is fair
    setInterval(() => { const s = game.st; if (game.running()) s.total = s.chart.notes.filter((n) => n.t <= s.t - 0.16 || n.hit).length; }, 200);
    game.cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = game.cv.getBoundingClientRect(); tap(Math.min(LANES - 1, Math.floor(((e.clientX - r.left) / r.width) * LANES))); });
    $$('[data-lane]', game.panel).forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(Number(b.dataset.lane)); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 90); }));
    addEventListener('keydown', (e) => { if (!game.running() || e.repeat || !(e.code in KEYS)) return; e.preventDefault(); tap(KEYS[e.code]); });
    const pick = $('[data-songs]', game.panel);
    (window.Chip?.THEMES ?? []).forEach((name) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', String(name === song)); b.addEventListener('click', () => { song = name; store.set('rhythm:song', name); $$('button', pick).forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }); pick.append(b); });
    $('[data-start]', game.panel).addEventListener('click', () => game.start());
    K.register('rhythm', { start: game.start, stop: () => { game.stop(); window.Chip?.stop(); }, key: () => {}, running: game.running }, 'Rhythm 316');
  }

  // =====================================================================================
  // 🎸 RIFF SQUADRON — a guitar ship, a swarm of bills that swoops down; waves get meaner
  // =====================================================================================
  {
    const W = 360, H = 560;
    const wave = (n) => { const foes = []; const rows = Math.min(5, 3 + Math.floor(n / 2)); for (let r = 0; r < rows; r++) for (let c = 0; c < 6; c++) foes.push({ hx: 40 + c * 52, hy: 70 + r * 40, x: 40 + c * 52, y: -40 - r * 30, kind: r === 0 && n % 3 === 2 ? 'boss' : r < 2 ? 'red' : 'bill', hp: r === 0 && n % 3 === 2 ? 3 : 1, dive: null, t: Math.random() * 6 }); return foes; };
    const game = make('squad', {
      reset: () => ({ alive: true, x: W / 2, target: W / 2, shots: [], bombs: [], foes: wave(0), n: 0, score: 0, lives: 3, t: 0, fire: 0, hurt: 0, fx: [], pieces: 0, banner: 1.5, left: false, right: false }),
      step: (s, dt) => {
        s.t += dt; s.banner -= dt; if (s.hurt > 0) s.hurt -= dt;
        if (s.left) s.target -= 260 * dt; if (s.right) s.target += 260 * dt;
        s.target = Math.max(20, Math.min(W - 20, s.target)); s.x += (s.target - s.x) * Math.min(1, dt * 14);
        s.fire -= dt; if (s.fire <= 0) { s.shots.push({ x: s.x, y: H - 70 }); s.fire = 0.26; }
        for (const b of s.shots) b.y -= 520 * dt; s.shots = s.shots.filter((b) => b.y > -20 && !b.gone);
        const sway = Math.sin(s.t * 1.2) * 20;
        for (const f of s.foes) {
          f.t += dt;
          if (f.dive) { f.dive.t += dt; const k = f.dive.t; f.x = f.dive.x0 + Math.sin(k * 2.4) * 90; f.y = f.dive.y0 + k * 210; if (f.y > H + 30) { f.y = -30; f.dive = null; } if (Math.random() < dt * 0.8) s.bombs.push({ x: f.x, y: f.y }); }
          else { f.x += (f.hx + sway - f.x) * Math.min(1, dt * 3); f.y += (f.hy - f.y) * Math.min(1, dt * 3); if (f.t > 4 + Math.random() * 30 && Math.random() < dt * (0.15 + s.n * 0.04)) { f.dive = { t: 0, x0: f.x, y0: f.y }; f.t = 0; } }
          for (const b of s.shots) if (!b.gone && Math.abs(b.x - f.x) < 18 && Math.abs(b.y - f.y) < 14) { b.gone = true; f.hp--; if (f.hp <= 0) { f.dead = true; s.score += (f.kind === 'boss' ? 400 : f.kind === 'red' ? 100 : 50) * (f.dive ? 2 : 1); sfx('stomp'); burst(s.fx, f.x, f.y, f.kind === 'bill' ? '#f2ecd8' : RED, 10, 120); } else sfx('coin'); }
          if (!f.dead && s.hurt <= 0 && Math.abs(f.x - s.x) < 22 && Math.abs(f.y - (H - 50)) < 20) { f.dead = true; hit(s); }
        }
        s.foes = s.foes.filter((f) => !f.dead);
        for (const b of s.bombs) { b.y += 230 * dt; if (s.hurt <= 0 && Math.abs(b.x - s.x) < 16 && Math.abs(b.y - (H - 50)) < 16) { b.gone = true; hit(s); } }
        s.bombs = s.bombs.filter((b) => b.y < H + 10 && !b.gone);
        if (!s.foes.length) { s.n++; s.foes = wave(s.n); s.banner = 1.5; s.score += 300; if (s.n % 2 === 0) s.pieces += piece(); }
        s.fx = stepFx(s.fx, dt, 0);
      },
      draw: (g, s) => {
        g.fillStyle = '#060608'; g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 60; i++) { const y = (i * 97 + s.t * (20 + (i % 3) * 30)) % H; g.fillRect((i * 61) % W, y, 1.5, 1.5); }
        for (const b of s.shots) S.drawItem(g, 'note', b.x, b.y, 18);
        g.fillStyle = GOLD; for (const b of s.bombs) { g.beginPath(); g.arc(b.x, b.y, 4, 0, Math.PI * 2); g.fill(); }
        for (const f of s.foes) {
          if (f.kind === 'boss') S.drawCollector(g, Math.floor(s.t * 4) % 2 ? 'a' : 'b', f.x - 18, f.y - 18, 36, 1);
          else { g.fillStyle = '#000'; g.fillRect(f.x - 17, f.y - 11, 34, 22); g.fillStyle = f.kind === 'red' ? '#e5737f' : '#f2ecd8'; g.fillRect(f.x - 15, f.y - 9, 30, 18); g.fillStyle = f.kind === 'red' ? RED2 : RED2; g.fillRect(f.x - 15, f.y - 9, 30, 4); text(g, '€', f.x, f.y + 3, 11, '#111'); }
        }
        drawFx(g, s.fx);
        if (!(s.hurt > 0 && Math.floor(s.t * 12) % 2)) { // the guitar ship with the hero riding it
          g.save(); g.translate(s.x, H - 44); g.rotate(-Math.PI / 2);
          g.fillStyle = '#8f1622'; g.beginPath(); g.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#d4a937'; g.fillRect(10, -3, 28, 6); g.fillStyle = '#111'; g.fillRect(36, -5, 8, 10); g.restore();
          drawHero(g, K.hero, s.x, H - 40, 26, 1, 'idle');
        }
        text(g, s.score.toLocaleString(), 12, 22, 18, '#fff', 'left'); text(g, '❤'.repeat(Math.max(0, s.lives)), W - 12, 22, 14, '#fff', 'right'); text(g, `Wave ${s.n + 1}`, W / 2, 22, 13, GOLD);
        if (s.banner > 0) text(g, s.n % 3 === 2 ? `Wave ${s.n + 1}: the Big Debt!` : `Wave ${s.n + 1}`, W / 2, H / 2, 26, '#fff');
      },
      done: (s) => finish('squad', s.score, s.t, 'The debts shot you down!', s.pieces),
    });
    const hit = (s) => { s.lives--; s.hurt = 1.5; sfx('hit'); buzz(60); burst(s.fx, s.x, H - 50, GOLD, 16, 140); if (s.lives <= 0) s.alive = false; };
    let px = 0;
    game.cv.addEventListener('pointerdown', (e) => { px = e.clientX; });
    game.cv.addEventListener('pointermove', (e) => { if (!(e.buttons & 1) || !game.running()) return; const r = game.cv.getBoundingClientRect(); game.st.target += ((e.clientX - px) / r.width) * W * 1.3; px = e.clientX; });
    const press = (k, down) => { const s = game.st; if (!s) return; if (k === 'left') s.left = down; if (k === 'right') s.right = down; };
    $$('[data-k]', game.panel).forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); press(b.dataset.k, true); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => b.addEventListener(ev, () => { b.classList.remove('on'); press(b.dataset.k, false); })); });
    $('[data-start]', game.panel).addEventListener('click', () => { game.start(); music('InsurREXion (MANIA)'); });
    K.register('squad', { start: () => { game.start(); music('InsurREXion (MANIA)'); }, stop: game.stop, key: (k, down = true) => press(k, down), hold: true, running: game.running }, 'Riff Squadron');
  }

  // =====================================================================================
  // 🍌 BANANA SLINGER — pull back, aim, fling bananas at the towers of debt crates
  // =====================================================================================
  {
    const W = 480, H = 300, GROUND = 270, SX = 70, SY = 210, G = 520, C = 22;
    const rnd = (seed) => () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const level = (n) => {
      const r = rnd(n * 31 + 7), cols = 2 + Math.min(4, Math.floor(n / 2) + 1), crates = [], foes = [];
      for (let c = 0; c < cols; c++) {
        const x = 230 + c * ((W - 260) / cols) + r() * 10, h = 1 + Math.floor(r() * Math.min(4, 2 + n / 2));
        for (let k = 0; k < h; k++) crates.push({ x, y: GROUND - (k + 1) * C, vx: 0, vy: 0, alive: true });
        if (r() < 0.8 || c === cols - 1) foes.push({ x: x + 1, y: GROUND - h * C - 20, vy: 0, alive: true });
      }
      return { crates, foes };
    };
    const game = make('sling', {
      reset: () => { const L = level(0); return { alive: true, n: 0, ...L, ammo: 3, ball: null, aim: null, score: 0, t: 0, fx: [], pieces: 0, banner: 1.4, settle: 0 }; },
      step: (s, dt) => {
        s.t += dt; s.banner -= dt;
        if (s.ball) {
          const b = s.ball; b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.y > GROUND - 6) { b.y = GROUND - 6; b.vy *= -0.35; b.vx *= 0.7; if (Math.abs(b.vx) < 20) b.rest = (b.rest ?? 0) + dt; }
          for (const c of s.crates) if (c.alive && b.x > c.x - 6 && b.x < c.x + C + 6 && b.y > c.y - 6 && b.y < c.y + C + 6) { const sp = Math.hypot(b.vx, b.vy); if (sp > 120) { c.alive = false; c.fly = { vx: b.vx * 0.6, vy: -120 }; s.score += 100; sfx('stomp'); burst(s.fx, c.x + C / 2, c.y + C / 2, '#8a6a3a', 10, 90); b.vx *= 0.6; b.vy *= 0.6; } else { b.vx = -b.vx * 0.3; } }
          for (const f of s.foes) if (f.alive && Math.abs(b.x - (f.x + 10)) < 16 && Math.abs(b.y - (f.y + 10)) < 16) knock(s, f);
          if (b.x > W + 30 || b.x < -30 || (b.rest ?? 0) > 0.6) { s.ball = null; s.settle = 1.2; }
        }
        // crates and collectors fall when what held them is gone
        for (const c of s.crates) { if (!c.alive) continue; const under = c.y + C >= GROUND - 0.5 || s.crates.some((o) => o !== c && o.alive && Math.abs(o.x - c.x) < C - 4 && Math.abs(o.y - (c.y + C)) < 1); if (!under) { c.vy += G * dt; c.y += c.vy * dt; const land = Math.min(GROUND - C, ...s.crates.filter((o) => o !== c && o.alive && Math.abs(o.x - c.x) < C - 4 && o.y > c.y).map((o) => o.y - C)); if (c.y >= land) { c.y = land; c.vy = 0; } } }
        for (const f of s.foes) { if (!f.alive) continue; const top = Math.min(GROUND - 20, ...s.crates.filter((o) => o.alive && Math.abs(o.x - f.x) < C - 2).map((o) => o.y - 20)); if (f.y < top - 0.5) { f.vy += G * dt; f.y += f.vy * dt; if (f.y >= top) { if (f.vy > 260) knock(s, f); f.y = top; f.vy = 0; } } }
        s.fx = stepFx(s.fx, dt);
        if (!s.ball && s.settle > 0) { s.settle -= dt; if (s.settle <= 0) {
          if (!s.foes.some((f) => f.alive)) { s.score += 500 + s.ammo * 1000; s.pieces += piece(); s.n++; const L = level(s.n); s.crates = L.crates; s.foes = L.foes; s.ammo = 3 + Math.min(2, Math.floor(s.n / 3)); s.banner = 1.4; }
          else if (s.ammo <= 0) s.alive = false;
        } }
      },
      draw: (g, s) => {
        const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#101826'); sky.addColorStop(1, '#3a1220'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
        g.fillStyle = '#1a1420'; g.beginPath(); g.moveTo(0, GROUND); for (let x = 0; x <= W; x += 30) g.lineTo(x, 200 + Math.sin(x * 0.02) * 20); g.lineTo(W, GROUND); g.fill();
        g.fillStyle = '#3b3f48'; g.fillRect(0, GROUND, W, H - GROUND); g.fillStyle = '#5a6a3a'; g.fillRect(0, GROUND, W, 3);
        g.fillStyle = '#6b4a2a'; g.fillRect(SX - 3, SY, 6, GROUND - SY); g.fillRect(SX - 14, SY - 10, 4, 14); g.fillRect(SX + 10, SY - 10, 4, 14);
        if (s.aim) { const [dx, dy] = s.aim; g.strokeStyle = '#2a1a0a'; g.lineWidth = 3; g.beginPath(); g.moveTo(SX - 12, SY - 8); g.lineTo(SX + dx, SY + dy); g.lineTo(SX + 12, SY - 8); g.stroke();
          let x = SX, y = SY, vx = -dx * 5, vy = -dy * 5; g.fillStyle = 'rgba(255,255,255,0.5)'; for (let i = 0; i < 14; i++) { x += vx * 0.05; vy += G * 0.05; y += vy * 0.05; g.fillRect(x, y, 2, 2); } S.drawItem(g, 'banana', SX + dx, SY + dy, 18); }
        drawHero(g, K.hero, SX - 30, GROUND, 34, 1, s.aim ? 'jump' : 'idle');
        for (const c of s.crates) { if (!c.alive) continue; g.fillStyle = '#6b4a2a'; g.fillRect(c.x, c.y, C, C); g.strokeStyle = '#3a2410'; g.strokeRect(c.x + 0.5, c.y + 0.5, C - 1, C - 1); g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + C, c.y + C); g.stroke(); text(g, '€', c.x + C / 2, c.y + C / 2, 10, '#d4a937'); }
        for (const f of s.foes) if (f.alive) S.drawCollector(g, 'a', f.x - 2, f.y - 2, 22, -1);
        if (s.ball) S.drawItem(g, 'banana', s.ball.x, s.ball.y, 16);
        drawFx(g, s.fx);
        text(g, s.score.toLocaleString(), 10, 16, 15, '#fff', 'left'); text(g, `Tower ${s.n + 1}`, W / 2, 16, 13, GOLD); text(g, '🍌'.repeat(Math.max(0, s.ammo)), W - 10, 16, 13, '#fff', 'right');
        if (s.banner > 0) text(g, `Tower ${s.n + 1}: pull back and let go!`, W / 2, 70, 18, '#fff');
      },
      done: (s) => finish('sling', s.score, s.t, 'Out of bananas!', s.pieces),
    });
    const knock = (s, f) => { f.alive = false; s.score += 500; sfx('secret'); buzz(20); burst(s.fx, f.x + 10, f.y + 10, GOLD, 16, 120); };
    let dragging = false;
    const toCanvas = (e) => { const r = game.cv.getBoundingClientRect(), k = Math.min(r.width / W, r.height / H), ox = (r.width - W * k) / 2, oy = (r.height - H * k) / 2; return [(e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k]; };
    const setAim = (x, y) => { let dx = x - SX, dy = y - SY; const d = Math.hypot(dx, dy), m = 70; if (d > m) { dx = (dx / d) * m; dy = (dy / d) * m; } game.st.aim = [Math.min(0, dx), dy]; };
    const fire = () => { const s = game.st; if (!s.aim || s.ball || s.ammo <= 0) { s.aim = null; return; } const [dx, dy] = s.aim; if (Math.hypot(dx, dy) < 12) { s.aim = null; return; } s.ball = { x: SX + dx, y: SY + dy, vx: -dx * 5, vy: -dy * 5 }; s.ammo--; s.aim = null; sfx('jump'); buzz(10); };
    game.cv.addEventListener('pointerdown', (e) => { if (!game.running() || game.st.ball) return; e.preventDefault(); dragging = true; try { game.cv.setPointerCapture(e.pointerId); } catch { /* */ } const [x, y] = toCanvas(e); setAim(Math.min(x, SX), y); });
    game.cv.addEventListener('pointermove', (e) => { if (!dragging) return; const [x, y] = toCanvas(e); setAim(x, y); });
    ['pointerup', 'pointercancel'].forEach((ev) => game.cv.addEventListener(ev, () => { if (dragging) { dragging = false; fire(); } }));
    // keyboard: arrows aim, Space flings
    const key = (k) => { const s = game.st; if (!game.running() || s.ball) return; s.aim = s.aim || [-40, 20]; let [dx, dy] = s.aim; if (k === 'left') dx = Math.max(-70, dx - 5); if (k === 'right') dx = Math.min(-10, dx + 5); if (k === 'up') dy -= 5; if (k === 'down') dy += 5; s.aim = [dx, Math.max(-70, Math.min(70, dy))]; if (k === 'drop') fire(); };
    $('[data-start]', game.panel).addEventListener('click', () => { game.start(); music('cornucopium'); });
    K.register('sling', { start: () => { game.start(); music('cornucopium'); }, stop: game.stop, key, running: game.running }, 'Banana Slinger');
  }

  // =====================================================================================
  // 👊 DEBT BRAWL — walk the street, punch through waves of debt collectors
  // =====================================================================================
  {
    const W = 480, H = 300, TOP = 190, BOT = 280, STAGE_W = 1600;
    const spawn = (s) => { const n = 2 + s.wave + s.stage; for (let i = 0; i < n; i++) s.foes.push({ x: s.cam + (i % 2 ? -40 : W + 40) + i * 30, y: TOP + 10 + Math.random() * (BOT - TOP - 20), hp: 3 + s.stage, hurt: 0, atk: 1 + Math.random(), alive: true, kb: 0 }); };
    const game = make('brawl', {
      reset: () => { const s = { alive: true, x: 80, y: 240, face: 1, hp: 100, cam: 0, foes: [], wave: 0, stage: 0, score: 0, t: 0, punch: 0, cool: 0, jump: 0, fx: [], pieces: 0, go: 0, banner: 1.4, keys: { left: false, right: false, up: false, down: false } }; spawn(s); return s; },
      step: (s, dt) => {
        s.t += dt; s.banner -= dt; s.cool -= dt; if (s.punch > 0) s.punch -= dt; if (s.jump > 0) s.jump -= dt;
        const sp = K.hero === 'rush' ? 150 : 120, k = s.keys;
        if (k.left) { s.x -= sp * dt; s.face = -1; } if (k.right) { s.x += sp * dt; s.face = 1; } if (k.up) s.y -= sp * 0.7 * dt; if (k.down) s.y += sp * 0.7 * dt;
        const right = s.go > 0 ? STAGE_W : s.cam + W - 20; s.x = Math.max(s.cam + 20, Math.min(right, s.x)); s.y = Math.max(TOP, Math.min(BOT, s.y));
        if (s.go > 0) { s.cam += (Math.min(STAGE_W - W, s.x - W * 0.35) - s.cam) * Math.min(1, dt * 3); if (s.x > s.goTo) { s.go = 0; spawn(s); s.banner = 1.2; } }
        for (const f of s.foes) {
          if (!f.alive) continue; f.hurt -= dt; f.atk -= dt; if (f.kb) { f.x += f.kb * dt; f.kb *= 0.9; if (Math.abs(f.kb) < 5) f.kb = 0; }
          const dx = s.x - f.x, dy = s.y - f.y;
          if (f.hurt <= 0 && !f.kb) { if (Math.abs(dx) > 34) f.x += Math.sign(dx) * 60 * dt; if (Math.abs(dy) > 4) f.y += Math.sign(dy) * 40 * dt; }
          if (Math.abs(dx) < 40 && Math.abs(dy) < 14 && f.atk <= 0 && f.hurt <= 0 && s.jump <= 0) { f.atk = 1.4 + Math.random() * 0.8; s.hp -= 8; sfx('hit'); buzz(40); burst(s.fx, s.x, s.y - 30, RED, 6, 60); if (s.hp <= 0) s.alive = false; }
        }
        if (s.foes.length && s.foes.every((f) => !f.alive)) {
          s.foes = []; s.wave++; s.score += 200;
          if (s.wave >= 3) { s.wave = 0; s.stage++; s.pieces += piece(); s.hp = Math.min(100, s.hp + 30); s.cam = 0; s.x = 80; s.banner = 1.6; spawn(s); }
          else { s.go = 1; s.goTo = Math.min(STAGE_W - 60, s.cam + W * 0.9); }
        }
        s.fx = stepFx(s.fx, dt);
      },
      draw: (g, s) => {
        const cam = Math.round(s.cam);
        const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b0b14'); sky.addColorStop(1, '#2a0d12'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 16; i++) { const bx = i * 110 - cam * 0.6; if (bx < -110 || bx > W) continue; const bh = 80 + (i * 37) % 60; g.fillStyle = '#1a1018'; g.fillRect(bx, TOP - bh, 100, bh); g.fillStyle = 'rgba(255,209,102,0.35)'; for (let w = 0; w < 6; w++) if ((i * 7 + w) % 3) g.fillRect(bx + 10 + (w % 3) * 30, TOP - bh + 14 + Math.floor(w / 3) * 26, 12, 14); if (i % 4 === 1) { g.fillStyle = '#b3121f'; g.fillRect(bx + 20, TOP - 30, 60, 14); text(g, 'LOANS 24/7', bx + 50, TOP - 23, 8, '#fff'); } }
        g.fillStyle = '#2a2d34'; g.fillRect(0, TOP - 10, W, H - TOP + 10); g.fillStyle = '#3b3f48'; for (let x = -((cam) % 40); x < W; x += 40) g.fillRect(x, BOT + 6, 30, 2);
        const actors = [...s.foes.filter((f) => f.alive).map((f) => ({ y: f.y, f })), { y: s.y, me: true }].sort((a, b) => a.y - b.y);
        for (const a of actors) {
          if (a.me) { const jy = s.jump > 0 ? Math.sin((s.jump / 0.5) * Math.PI) * 30 : 0; g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(s.x - cam - 10, s.y - 2, 20, 4); drawHero(g, K.hero, s.x - cam, s.y - jy, 44, s.face, s.jump > 0 ? 'jump' : (s.keys.left || s.keys.right || s.keys.up || s.keys.down) ? runFrame(s.t) : 'idle'); if (s.punch > 0) { g.fillStyle = GOLD; g.fillRect(s.x - cam + s.face * 16 - 4, s.y - 26 - jy, 10, 8); text(g, 'POW', s.x - cam + s.face * 34, s.y - 40 - jy, 10, GOLD); } }
          else { const f = a.f; if (f.hurt > 0 && Math.floor(s.t * 20) % 2) continue; g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(f.x - cam - 10, f.y - 2, 20, 4); S.drawCollector(g, Math.floor(s.t * 5 + f.y) % 2 ? 'a' : 'b', f.x - cam - 16, f.y - 32, 32, s.x > f.x ? 1 : -1); }
        }
        drawFx(g, s.fx, cam);
        g.fillStyle = '#000'; g.fillRect(10, 10, 104, 12); g.fillStyle = s.hp > 30 ? '#4b8f7a' : RED; g.fillRect(12, 12, Math.max(0, s.hp), 8);
        text(g, s.score.toLocaleString(), W - 10, 16, 15, '#fff', 'right'); text(g, `Street ${s.stage + 1} · wave ${s.wave + 1}/3`, W / 2, 16, 12, GOLD);
        if (s.go > 0 && Math.floor(s.t * 3) % 2) text(g, 'GO →', W - 50, H / 2, 24, GOLD);
        if (s.banner > 0) text(g, s.wave === 0 ? `Street ${s.stage + 1}: collect yourself!` : 'Here they come!', W / 2, 80, 20, '#fff');
      },
      done: (s) => finish('brawl', s.score, s.t, 'Knocked out by the collectors!', s.pieces),
    });
    const attack = () => {
      const s = game.st; if (!game.running() || s.cool > 0) return; s.punch = 0.15; s.cool = 0.28; sfx('jump');
      for (const f of s.foes) { if (!f.alive) continue; const dx = (f.x - s.x) * s.face; if (dx > -6 && dx < 52 && Math.abs(f.y - s.y) < 16) { f.hp--; f.hurt = 0.3; f.kb = s.face * 160; s.score += 50; burst(s.fx, f.x, f.y - 20, '#fff', 6, 80); sfx('stomp'); if (f.hp <= 0) { f.alive = false; s.score += 200; buzz(15); burst(s.fx, f.x, f.y - 20, GOLD, 14, 140); } } }
    };
    const jump = () => { const s = game.st; if (game.running() && s.jump <= 0) { s.jump = 0.5; sfx('jump'); } };
    const press = (k, down) => { const s = game.st; if (!s) return; if (k in s.keys) s.keys[k] = down; if (down && k === 'drop') attack(); };
    // one-thumb joystick for moving, buttons for punch and jump
    const stick = $('[data-stick]', game.panel), knob = $('[data-knob]', game.panel);
    const steer = (e) => { const r = stick.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5; const s = game.st; if (!s) return; s.keys.left = dx < -0.12; s.keys.right = dx > 0.12; s.keys.up = dy < -0.12; s.keys.down = dy > 0.12; knob.style.transform = `translate(${Math.max(-1, Math.min(1, dx * 2)) * 22}px, ${Math.max(-1, Math.min(1, dy * 2)) * 22}px)`; };
    const release = () => { const s = game.st; if (s) Object.keys(s.keys).forEach((k) => { s.keys[k] = false; }); knob.style.transform = ''; };
    stick.addEventListener('pointerdown', (e) => { e.preventDefault(); try { stick.setPointerCapture(e.pointerId); } catch { /* */ } steer(e); });
    stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture?.(e.pointerId)) steer(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => stick.addEventListener(ev, release));
    $('[data-punch]', game.panel).addEventListener('pointerdown', (e) => { e.preventDefault(); attack(); buzz(8); });
    $('[data-jumpbtn]', game.panel).addEventListener('pointerdown', (e) => { e.preventDefault(); jump(); });
    addEventListener('keydown', (e) => { if (game.running() && (e.code === 'KeyX' || e.code === 'ShiftLeft')) { e.preventDefault(); jump(); } });
    $('[data-start]', game.panel).addEventListener('click', () => { game.start(); music('Gray Gatz Be'); });
    K.register('brawl', { start: () => { game.start(); music('Gray Gatz Be'); }, stop: game.stop, key: (k, down = true) => press(k, down), hold: true, running: game.running }, 'Debt Brawl');
  }

  // =====================================================================================
  // 🐵 PET D.O.M. — feed him, play with him, wash him, tuck him in. He levels up as you care for him.
  // =====================================================================================
  {
    const panel = $('[data-game="pet"]'), cv = $('canvas[data-canvas]', panel), g = cv.getContext('2d'), W = cv.width, H = cv.height;
    const DOM = new Image(); DOM.src = 'dom.svg';
    const DECAY = { food: 6, fun: 8, clean: 4, energy: 5 }; // points lost per hour
    const LINES = ['Bananas are a food group. Ask anyone.', 'I practised the Killer Maze riff all night. The neighbours did not.', 'Fun fact: 316 bananas would fill exactly one tour bus.', 'If you like the band, one share helps more than you think.', 'The studio eats money like I eat bananas. A coffee on Ko-fi helps!', 'RUSH says I sing flat. I say he mixes sharp.', 'I am not lazy, I am in energy-saving mode.', 'Debts are heavy. Grace is free. John 3:16.', 'Play the other games and I get bananas. Teamwork!'];
    const load = () => { const d = store.get('pet', null) || { food: 80, fun: 80, clean: 80, energy: 80, bananas: 5, xp: 0, lvl: 1, t: Date.now(), ends: store.get('ends', 0), sleep: false }; return d; };
    const save = (d) => store.set('pet', d);
    const tickStats = (d) => {
      const hrs = Math.min(72, (Date.now() - d.t) / 36e5); d.t = Date.now();
      for (const k of Object.keys(DECAY)) d[k] = Math.max(0, d[k] - DECAY[k] * hrs * (k === 'energy' && d.sleep ? -3 : 1));
      d.energy = Math.min(100, d.energy);
      const ends = store.get('ends', 0); if (ends > (d.ends ?? 0)) { const won = Math.min(20, (ends - (d.ends ?? 0)) * 2); d.bananas += won; d.ends = ends; if (won) toast(`🍌 +${won} bananas for playing the other games!`); }
      return d;
    };
    let d = tickStats(load()); save(d);
    let say = LINES[Math.floor(Math.random() * LINES.length)], sayT = 6, anim = 0, animKind = '', t = 0, raf = 0, prev = performance.now(), active = false; const fx = [];
    const mood = () => { const low = Math.min(d.food, d.fun, d.clean, d.energy); return d.sleep ? 'sleep' : low < 20 ? 'sad' : low < 50 ? 'meh' : 'happy'; };
    const gain = (xp) => { d.xp += xp; if (d.xp >= d.lvl * 100) { d.xp -= d.lvl * 100; d.lvl++; sfx('piece'); toast(`🐵 Mr. D.O.M. is now level ${d.lvl}!`); if (d.lvl % 2 === 0) piece(); window.FanPass?.add(10); } };
    const act = (kind) => {
      d = tickStats(d);
      if (d.sleep && kind !== 'sleep') { say = 'Shh… I am sleeping. Tap 💤 to wake me.'; sayT = 3; return; }
      if (kind === 'feed') { if (d.bananas <= 0) { say = 'No bananas left! Play a game to earn more.'; sayT = 4; return; } if (d.food > 95) { say = 'I am full. Even I have limits. Barely.'; sayT = 3; return; } d.bananas--; d.food = Math.min(100, d.food + 25); gain(5); sfx('coin'); burst(fx, W / 2, H * 0.55, GOLD, 10, 80); say = ['Mmm, banana!', 'Five stars. Would eat again.', 'This one tastes like a power chord.'][Math.floor(Math.random() * 3)]; }
      if (kind === 'play') { if (d.energy < 10) { say = 'Too tired to rock. Bedtime?'; sayT = 3; return; } d.fun = Math.min(100, d.fun + 22); d.energy = Math.max(0, d.energy - 8); d.food = Math.max(0, d.food - 4); gain(6); sfx('secret'); burst(fx, W / 2, H * 0.4, RED, 14, 120); say = ['Air guitar solo!', 'Headbang time!', 'Again! Again!'][Math.floor(Math.random() * 3)]; }
      if (kind === 'wash') { d.clean = 100; gain(4); sfx('line'); for (let i = 0; i < 16; i++) burst(fx, W / 2 + (Math.random() - 0.5) * 120, H * 0.5 + (Math.random() - 0.5) * 80, '#bfe3ff', 1, 30); say = 'Squeaky clean. Ready for the stage.'; }
      if (kind === 'sleep') { d.sleep = !d.sleep; say = d.sleep ? 'Good night… zzz' : 'Morning! What did I miss?'; }
      animKind = kind; anim = 0.8; sayT = 3.5; buzz(10); save(d); render();
    };
    const bar = (x, y, label, v, color) => { text(g, label, x, y, 14, '#fff', 'left', 800); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 22, y - 5, 110, 10); g.fillStyle = v < 20 ? RED : color; g.fillRect(x + 22, y - 5, 1.1 * v, 10); };
    const draw = () => {
      const night = d.sleep;
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, night ? '#05050a' : '#1c1c28'); bg.addColorStop(1, night ? '#0a0a14' : '#2a0d12'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = night ? '#0d0d14' : '#3a2a20'; g.fillRect(0, H * 0.78, W, H * 0.22); // floor
      g.fillStyle = night ? '#111' : '#d4a937'; g.fillRect(20, H * 0.2, 60, 40); text(g, '316', 50, H * 0.2 + 20, 14, night ? '#333' : '#000'); // poster
      if (night) { g.fillStyle = '#f4ecd0'; g.beginPath(); g.arc(W - 50, 50, 14, 0, Math.PI * 2); g.fill(); }
      const bob = d.sleep ? Math.sin(t * 1.5) * 2 : Math.sin(t * 3) * 3, size = 150 + Math.min(40, d.lvl * 3);
      const jx = animKind === 'play' && anim > 0 ? Math.sin(anim * 20) * 8 : 0, jy = animKind === 'play' && anim > 0 ? -Math.abs(Math.sin(anim * 10)) * 20 : 0;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(W / 2, H * 0.8, size * 0.35, 10, 0, 0, Math.PI * 2); g.fill();
      g.save(); if (d.clean < 30) g.filter = 'sepia(0.6) brightness(0.8)'; if (DOM.complete) g.drawImage(DOM, W / 2 - size / 2 + jx, H * 0.48 - size / 2 + bob + jy, size, size); g.restore();
      if (d.clean < 30) { g.fillStyle = 'rgba(90,70,40,0.6)'; for (let i = 0; i < 6; i++) g.fillRect(W / 2 - 40 + i * 15, H * 0.42 + (i % 3) * 18, 6, 6); }
      if (d.sleep) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, W, H); text(g, 'z', W / 2 + 60, H * 0.3 - (t * 20) % 40, 22, '#bfe3ff'); text(g, 'Z', W / 2 + 80, H * 0.25 - (t * 15) % 50, 28, '#bfe3ff'); }
      const m = mood(); text(g, { happy: '😄', meh: '😐', sad: '😢', sleep: '😴' }[m], W / 2 + size * 0.38, H * 0.48 - size * 0.38 + bob, 26);
      drawFx(g, fx);
      if (sayT > 0) { g.font = `800 13px ${FONT}`; const lines = []; let line = ''; for (const w of say.split(' ')) { if (g.measureText(`${line} ${w}`).width > W - 60) { lines.push(line); line = w; } else line = line ? `${line} ${w}` : w; } lines.push(line); g.fillStyle = 'rgba(255,255,255,0.95)'; const bh = lines.length * 17 + 14; g.fillRect(20, 12, W - 40, bh); lines.forEach((l, i) => text(g, l, W / 2, 26 + i * 17, 13, '#000', 'center', 800)); }
      const y0 = H - 66; bar(16, y0, '🍌', d.food, GOLD); bar(16, y0 + 22, '🎸', d.fun, RED); bar(W / 2 + 4, y0, '🫧', d.clean, '#bfe3ff'); bar(W / 2 + 4, y0 + 22, '⚡', d.energy, '#4b8f7a');
      text(g, `Level ${d.lvl} · ${d.bananas} 🍌`, W / 2, H - 14, 13, GOLD);
    };
    const loop = (now) => { const dt = Math.min(0.05, (now - prev) / 1000); prev = now; t += dt; if (anim > 0) anim -= dt; if (sayT > 0) sayT -= dt; else if (Math.random() < dt * 0.08) { say = LINES[Math.floor(Math.random() * LINES.length)]; sayT = 5; } const nf = stepFx(fx, dt, 120); fx.length = 0; fx.push(...nf); draw(); if (active) raf = requestAnimationFrame(loop); };
    const render = () => { if (!active) draw(); };
    $$('[data-pet]', panel).forEach((b) => b.addEventListener('click', () => act(b.dataset.pet)));
    DOM.addEventListener('load', render);
    // the pet runs while its tab is open; stats keep changing in real time even when you are away
    const start = () => { d = tickStats(load()); save(d); if (!active) { active = true; prev = performance.now(); raf = requestAnimationFrame(loop); } };
    const stop = () => { active = false; cancelAnimationFrame(raf); save(d); };
    new MutationObserver(() => { if (!panel.hidden) start(); else stop(); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    if (!panel.hidden) start(); else draw();
    K.register('pet', { start, stop, key: () => {}, running: () => false }, 'Pet D.O.M.');
    window.__pet = { get data() { return d; }, act };
  }
})();
