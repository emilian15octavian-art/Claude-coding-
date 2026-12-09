/* Bleeding Debts 316 · Fan pass: a visit streak, badges and a fan level for things fans already enjoy doing here
   (coming back, playing, finding secrets, answering the survey, installing the app). Everything stays on this
   device: no account, no tracking, nothing sent anywhere. Also shows ONE gentle "install the app" card, only to
   fans who came back on another day, at most once a month. Used on every page and by the games (/play/). */
(() => {
  if (window.FanPass) return;
  const KEY = 'bd316fan';
  const BADGES = {
    welcome: ['👋', 'First visit', 'Opened the site', 10],
    streak3: ['🔥', '3 days in a row', 'Came back 3 days in a row', 30],
    streak7: ['⚡', 'Week streak', 'Came back 7 days in a row', 70],
    streak30: ['👑', 'Month streak', 'Came back 30 days in a row', 300],
    gamer: ['🎮', 'Player', 'Finished a game run on Play', 20],
    piece: ['🧩', 'Piece collector', 'Won a puzzle piece', 20],
    photo: ['🖼️', 'Curator', 'Put a library photo together', 50],
    secret: ['☦️', '316 hunter', 'Found a hidden 316 secret', 32],
    verse: ['📖', 'Daily verse', 'Opened the Today screen', 10],
    voice: ['🗳️', 'Fan voice', 'Answered the fan survey', 50],
    pocket: ['📲', 'Pocket fan', 'Installed the app', 50],
  };
  const LEVELS = [[0, 'Newcomer'], [50, 'Debt Collector'], [150, 'Riff Apprentice'], [300, 'Orthobro'], [600, 'Legend 316']];
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayNum = (s) => Math.round(Date.parse(`${s}T12:00:00Z`) / 864e5);
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d === 'object') return d; } catch { /* */ } return { points: 0, badges: {}, last: '', streak: 0, best: 0, days: 0 }; };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } };
  const level = (p) => { let i = 0; LEVELS.forEach(([min], k) => { if (p >= min) i = k; }); const next = LEVELS[i + 1]; return { name: LEVELS[i][1], n: i + 1, next: next ? next[0] : null, nextName: next ? next[1] : null }; };

  // a small toast at the top of the screen (clear of the chat button and the blog card in the corners)
  let toastEl = null, toastT = 0;
  const toast = (html) => {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('a'); toastEl.href = '/fan/'; toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = 'position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:60;display:flex;gap:.5rem;align-items:center;max-width:min(92vw,26rem);padding:.55rem 1rem;border-radius:999px;background:#fff;color:#000;font:800 14px/1.3 Nunito,system-ui,sans-serif;text-decoration:none;box-shadow:0 10px 30px rgb(0 0 0 / .45)';
      document.body.append(toastEl);
    }
    const playing = document.body.classList.contains('playing'); // in a game: small, tap-through, never over the controls
    toastEl.style.pointerEvents = playing ? 'none' : ''; toastEl.style.fontSize = playing ? '12px' : '14px'; toastEl.style.maxWidth = playing ? 'calc(100vw - 7rem)' : 'min(92vw,26rem)'; toastEl.style.top = playing ? 'calc(env(safe-area-inset-top) + 3.4rem)' : 'max(12px,env(safe-area-inset-top))'; // below the game's own notice
    toastEl.textContent = html; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 3800);
  };

  const earn = (id, quiet = false) => {
    const b = BADGES[id]; if (!b) return false;
    const d = load(); if (d.badges[id]) return false;
    const before = level(d.points).n;
    d.badges[id] = today(); d.points += b[3]; save(d);
    const after = level(d.points);
    if (!quiet) toast(after.n > before ? `🏅 ${b[0]} ${b[1]} (+${b[3]}) · New fan level: ${after.name}!` : `🏅 Badge: ${b[0]} ${b[1]} (+${b[3]} fan points)`);
    return true;
  };
  const add = (pts) => { const d = load(); d.points += Math.max(0, Math.floor(pts)); save(d); };

  // the visit streak (once per calendar day)
  const visit = () => {
    const d = load(), t = today();
    if (d.last === t) return d;
    const gap = d.last ? dayNum(t) - dayNum(d.last) : 99;
    d.streak = gap === 1 ? d.streak + 1 : 1; d.best = Math.max(d.best || 0, d.streak); d.days = (d.days || 0) + 1; d.last = t; d.points += 5;
    save(d);
    if (!d.badges.welcome) earn('welcome', true);
    if (d.streak >= 3) earn('streak3'); if (d.streak >= 7) earn('streak7'); if (d.streak >= 30) earn('streak30');
    return load();
  };

  // ---- the one gentle install card ----
  const standalone = () => matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://');
  // one install prompt per page, shared with the footer's Install button (window.__bip)
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__bip = e; });
  addEventListener('appinstalled', () => earn('pocket'));
  const installCard = () => {
    const d = load(), now = Date.now();
    if (standalone() || /^\/(admin|tools)\//.test(location.pathname)) return;
    if ((d.days || 0) < 2 || (d.installAsked && now - d.installAsked < 30 * 864e5)) return;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS reports a Mac
    if (!window.__bip && !ios) return;
    if (document.querySelector('[data-blogpop]:not([hidden]), dialog[open], [popover]:popover-open')) return; // never on top of something else
    d.installAsked = now; save(d);
    const card = document.createElement('aside'); card.setAttribute('aria-label', 'Install the app');
    card.style.cssText = 'position:fixed;left:1rem;right:1rem;bottom:calc(1rem + 56px + env(safe-area-inset-bottom));z-index:55;max-width:24rem;margin:0 auto;padding:.9rem 1rem;border-radius:1rem;background:#111114;color:#fff;border:1px solid #2e2e36;box-shadow:0 12px 32px rgb(0 0 0 / .5);font:15px/1.4 Nunito,system-ui,sans-serif';
    const p = document.createElement('p'); p.style.margin = '0 0 .6rem';
    const h = document.createElement('b'); h.textContent = '📲 Keep the band in your pocket';
    const pts = document.createElement('b'); pts.textContent = '+50 fan points'; pts.style.color = '#ffd166';
    p.append(h, document.createElement('br'), 'Install the app: the Today screen, the games and new songs one tap away. ', pts);
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:.5rem;flex-wrap:wrap';
    const btn = (label, primary) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.style.cssText = `min-height:44px;padding:.4rem 1rem;border-radius:999px;font:900 14px Nunito,system-ui,sans-serif;cursor:pointer;${primary ? 'background:#e5383b;color:#fff;border:0' : 'background:transparent;color:#fff;border:1px solid #2e2e36'}`; return b; };
    const yes = btn(ios ? 'Show me how' : 'Install', true), no = btn('Not now', false);
    yes.addEventListener('click', async () => {
      const bip = window.__bip;
      if (bip) { window.__bip = null; try { await bip.prompt(); const c = await bip.userChoice; if (c.outcome === 'accepted') earn('pocket'); } catch { /* already used */ } card.remove(); }
      else p.textContent = 'On iPhone / iPad: tap Share (the square with the arrow), then Add to Home Screen.';
    });
    no.addEventListener('click', () => card.remove());
    row.append(yes, no); card.append(p, row); document.body.append(card);
  };

  const ready = () => {
    const d = visit();
    if (standalone()) earn('pocket', true);
    if (d.days >= 2) setTimeout(installCard, 15000);
  };
  window.FanPass = { BADGES, LEVELS, data: load, earn, add, level, visit };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
