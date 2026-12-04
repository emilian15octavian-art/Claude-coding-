// The Palace client: intro, zones, hotspots, puzzles, HUD and saving. Data: src/data/palaceWorld.ts.
// CSP-safe: only textContent/createElement and CSS custom properties via style.setProperty (no inline style strings).
import { clues, emptyLines, hourOf, maze, noteOfDay, relicsNeeded, returnLines, signal, signalPattern, type DailyNote, searchZones, totalProgress, zoneProgress, zones, type ClueId, type PalaceState, type ZoneId } from '../../data/palaceWorld';
import { clearAll, entryChoice, introSeen, load, markDoorPassed, markIntroSeen, save, setEntryChoice } from './state';
import { createDeck, type DeckTrack } from './deck';
import { createSound } from './sound';
import { createMaze } from './maze';

export const start = () => {
  const root = document.querySelector<HTMLElement>('[data-palace]');
  if (!root) return;
  const pal: HTMLElement = root; // narrowed copy for hoisted function declarations below
  const S = JSON.parse(root.dataset.s || '{}') as Record<string, string>;
  const F = JSON.parse(root.dataset.f || '{}') as Record<string, string | number>;
  const world = JSON.parse(root.dataset.world || '{}') as { tracks: DeckTrack[]; cipher: { answer: string; song: string; start: string; title: string } };
  const $ = <T extends Element = HTMLElement>(sel: string, el: ParentNode = root) => el.querySelector<T>(sel)!;
  const $$ = <T extends Element = HTMLElement>(sel: string, el: ParentNode = root) => [...el.querySelectorAll<T>(sel)];
  const key = (k: string) => k.replace(/^palace\./, '');
  const fmt = (k: string, vars: Record<string, string | number> = {}) =>
    (S[key(k)] ?? k).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : v in F ? String(F[v]) : m));

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let state: PalaceState = load(!reduce);
  // every save flashes a small "saved" tick (at most once a second)
  let savedAt = 0;
  const persist = () => {
    save(state);
    const tick = root.querySelector<HTMLElement>('[data-saved]');
    if (!tick || Date.now() - savedAt < 1000) return;
    savedAt = Date.now();
    tick.classList.remove('show'); void tick.offsetWidth; tick.classList.add('show');
  };
  const live = $('[data-live]');

  /* ---------- readout + announcements ---------- */
  const say = (lines: string[], actions: Array<{ label: string; run: () => void }> = []) => {
    renderObjective();
    const zone = $(`[data-zone="${state.zone}"]`);
    const box = zone?.querySelector<HTMLElement>('[data-read]');
    if (box) {
      box.replaceChildren(...lines.map((l) => { const p = document.createElement('p'); p.textContent = l; return p; }));
      if (actions.length) {
        const row = document.createElement('div'); row.className = 'row';
        for (const a of actions) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = a.label; b.addEventListener('click', a.run); row.append(b); }
        box.append(row);
      }
    }
    live.textContent = '';
    window.setTimeout(() => { live.textContent = lines.join(' '); }, 30);
  };

  /* ---------- front door: this session never gets sent here again; the way out is always on screen ---------- */
  markDoorPassed();
  const prefs = $$<HTMLInputElement>('[data-entry-pref]');
  const syncPrefs = () => { const site = entryChoice() === 'site'; for (const p of prefs) p.checked = site; };
  for (const p of prefs) p.addEventListener('change', () => { setEntryChoice(p.checked ? 'site' : 'palace'); syncPrefs(); });
  syncPrefs();
  const exitHref = $<HTMLAnchorElement>('[data-exit]').href;

  /* ---------- settings: motion/FX, text mode, ambience ---------- */
  root.querySelector('[data-saved]')?.addEventListener('animationend', (e) => (e.currentTarget as HTMLElement).classList.remove('show'));
  const fxBox = $<HTMLInputElement>('[data-fx]');
  const vibBox = $<HTMLInputElement>('[data-vibrate]');
  vibBox.addEventListener('change', () => { state.vibrate = vibBox.checked; persist(); });
  const textBtn = $<HTMLButtonElement>('[data-text]');
  const ambBtn = $<HTMLButtonElement>('[data-amb]');
  const applySettings = () => {
    root.classList.toggle('fx-off', !state.fx);
    document.documentElement.classList.toggle('fx-off', !state.fx);
    root.classList.toggle('text-mode', state.text);
    fxBox.checked = state.fx;
    vibBox.checked = state.vibrate;
    textBtn.setAttribute('aria-pressed', String(state.text));
    ambBtn.setAttribute('aria-pressed', String(state.ambience));
  };
  /* ---------- sound: synthesized room tone per zone + effects, own volumes, only after a gesture ---------- */
  const levels = () => ({ sound: state.sound, tone: state.tone, muted: state.muted, toneOn: state.ambience });
  const sound = createSound(levels());
  let gestured = false;
  const gesture = () => { if (gestured) { sound.resume(); return; } gestured = true; sound.unlock(); };
  // no room tone in a background tab or on a locked phone; back on when the page is shown again
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound.suspend(); else if (gestured) sound.resume(); });
  addEventListener('pagehide', () => sound.suspend());
  addEventListener('pageshow', () => { if (gestured && !document.hidden) sound.resume(); });
  document.addEventListener('pointerdown', gesture, { once: true });
  document.addEventListener('keydown', gesture, { once: true });
  const vol = $$<HTMLInputElement>('[data-vol]');
  const muteBox = $<HTMLInputElement>('[data-mute]');
  const syncSound = () => {
    for (const v of vol) { v.value = String(Math.round((v.dataset.vol === 'tone' ? state.tone : state.sound) * 100)); v.disabled = state.muted; }
    muteBox.checked = state.muted;
    sound.setLevels(levels());
  };
  for (const v of vol) v.addEventListener('input', () => { const n = Number(v.value) / 100; if (v.dataset.vol === 'tone') state.tone = n; else state.sound = n; sound.setLevels(levels()); persist(); });
  muteBox.addEventListener('change', () => { state.muted = muteBox.checked; syncSound(); persist(); });

  /* ---------- text size (on <html>, so every rem grows) ---------- */
  const sizes = $$<HTMLInputElement>('input[name="pal-size"]');
  const applySize = () => {
    for (const n of [1, 2]) document.documentElement.classList.toggle(`pal-size-${n}`, state.size === n);
    for (const r of sizes) r.checked = Number(r.value) === state.size;
  };
  for (const r of sizes) r.addEventListener('change', () => { if (r.checked) { state.size = Number(r.value); applySize(); persist(); } });

  /* ---------- light: the lamp colour follows the local hour ---------- */
  root.classList.add(`hour-${hourOf(new Date().getHours())}`);
  fxBox.addEventListener('change', () => { state.fx = fxBox.checked; applySettings(); persist(); });
  textBtn.addEventListener('click', () => { state.text = !state.text; applySettings(); persist(); });
  ambBtn.addEventListener('click', () => { state.ambience = !state.ambience; gesture(); sound.setLevels(levels()); applySettings(); persist(); });

  /* ---------- audio deck ---------- */
  const deck = createDeck(root, world.tracks, S, (id) => {
    sound.duck(!!id);
    for (const li of $$('[data-play]')) li.closest('.track')?.classList.toggle('playing', li.dataset.play === id);
  });
  for (const b of $$<HTMLButtonElement>('[data-play]')) b.addEventListener('click', () => { void deck.play(b.dataset.play); });

  /* ---------- zones, breadcrumb, map ---------- */
  const zoneById = new Map(zones.map((z) => [z.id, z]));
  const crumbs = $('[data-crumbs]');
  const chain = (id: ZoneId): ZoneId[] => { const out: ZoneId[] = []; let z: ZoneId | null = id; while (z) { out.unshift(z); z = zoneById.get(z)!.parent; } return out; };
  const renderCrumbs = () => {
    crumbs.replaceChildren(...chain(state.zone).map((id, i, all) => {
      const li = document.createElement('li');
      const name = fmt(zoneById.get(id)!.name);
      if (i === all.length - 1) { const s = document.createElement('span'); s.textContent = name; s.setAttribute('aria-current', 'location'); li.append(s); }
      else { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.addEventListener('click', () => (id === 'gate' ? playIntro() : goZone(id))); li.append(b); }
      return li;
    }));
  };
  const renderMap = () => {
    for (const b of $$<HTMLButtonElement>('[data-map]')) {
      const id = b.dataset.map as ZoneId;
      const open = state.open.includes(id);
      b.disabled = !open;
      const p = searchZones.includes(id) ? zoneProgress(state, id) : null;
      const where = id === state.zone ? S.here : open ? S.go : S.locked;
      b.querySelector('[data-map-state]')!.textContent = p && open ? `${where} · ${p.n === p.total ? '✓ ' : ''}${fmt('progress', { n: p.n, total: p.total })}` : where;
      if (id === state.zone) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current');
    }
  };
  const unlock = (id: ZoneId) => { if (!state.open.includes(id)) state.open.push(id); };

  let mazeCtl: ReturnType<typeof createMaze> | null = null;
  const goZone = (id: ZoneId, focus = true) => {
    if (id === 'gate') { playIntro(); return; }
    if (!state.open.includes(id)) return;
    if (state.zone === 'maze' && id !== 'maze') mazeCtl?.leave();
    state.zone = id;
    sound.setZone(id);
    for (const z of $$('[data-zone]')) z.hidden = z.dataset.zone !== id;
    renderCrumbs(); renderMap(); renderProgress(); renderObjective(); persist();
    if (id === 'maze') mazeCtl?.enter();
    if (focus) $(`[data-zone="${id}"] .zone-title`).focus({ preventScroll: false });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  for (const b of $$<HTMLButtonElement>('[data-go]')) b.addEventListener('click', () => goZone(b.dataset.go as ZoneId));

  /* ---------- dialogs ---------- */
  const dialogs = new Map($$<HTMLDialogElement>('dialog[data-dlg]').map((d) => [d.dataset.dlg!, d]));
  const openDlg = (name: string) => {
    const d = dialogs.get(name); if (!d || d.open) return;
    for (const other of dialogs.values()) if (other.open) other.close();
    if (name === 'map') renderMap();
    if (name === 'inv') renderInventory();
    d.showModal();
  };
  for (const b of $$<HTMLButtonElement>('[data-open]')) b.addEventListener('click', () => openDlg(b.dataset.open!));
  for (const d of dialogs.values()) {
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    for (const c of $$<HTMLButtonElement>('[data-close]', d)) c.addEventListener('click', () => d.close());
  }
  for (const b of $$<HTMLButtonElement>('[data-map]')) b.addEventListener('click', () => { dialogs.get('map')!.close(); goZone(b.dataset.map as ZoneId); });

  /* ---------- inventory ---------- */
  const clueText = (id: string) => fmt(clues[id as ClueId]);
  const invCount = $('[data-inv-count]');
  const renderInventory = () => {
    const items: string[] = [];
    if (state.solved.includes('gate')) items.push(fmt('iCode', { code: String(F.code) }));
    if (state.items.includes('key')) items.push(S.iKey);
    $('[data-epilogue-open]').hidden = !state.items.includes('medallion');
    if (state.items.includes('medallion')) items.push(S.iMedallion);
    else if (state.relics.length) items.push(fmt('iRelic', { n: state.relics.length, total: maze.nodes.filter((n) => n.relic).length }));
    const li = (t: string) => { const e = document.createElement('li'); e.textContent = t; return e; };
    $('[data-items]').replaceChildren(...(items.length ? items.map(li) : [li(S.empty)]));
    $('[data-clues]').replaceChildren(...(state.clues.length ? state.clues.map((c) => li(clueText(c))) : [li(S.empty)]));
  };
  const updateInventory = () => {
    const n = state.items.length + state.clues.length + (state.solved.includes('gate') ? 1 : 0) + (state.items.includes('medallion') ? 0 : state.relics.length ? 1 : 0);
    invCount.hidden = n === 0; invCount.textContent = String(n);
  };

  /* ---------- hotspots ---------- */
  const spots = new Map($$<HTMLButtonElement>('[data-spot]').map((b) => [b.dataset.spot!, b]));
  for (const b of spots.values()) { b.style.setProperty('--x', `${b.dataset.x}%`); b.style.setProperty('--y', `${b.dataset.y}%`); }
  const codeForm = $<HTMLFormElement>('[data-code]');
  const codeInput = $<HTMLInputElement>('#pal-code');
  const markFound = (id: string) => {
    spots.get(id)?.classList.add('found');
    if (state.found.includes(id)) return;
    state.found.push(id);
    found(spots.get(id)!);
  };
  const enterMaze = () => { unlock('maze'); persist(); goZone('maze'); };
  const enterBackstage = () => { unlock('backstage'); state.solved.includes('stage') || state.solved.push('stage'); persist(); goZone('backstage'); };
  const renderSpots = () => {
    for (const [id, b] of spots) b.classList.toggle('found', state.found.includes(id));
    codeForm.hidden = !state.found.includes('padlock') || state.solved.includes('gate');
    const lock = (id: string, locked: boolean) => {
      const b = spots.get(id)!; b.toggleAttribute('data-locked', locked);
      // screen readers hear the lock too, not only the dimmed look
      const label = b.querySelector('.spot-label')!.textContent ?? '';
      if (locked) b.setAttribute('aria-label', `${label} (${S.locked})`); else b.removeAttribute('aria-label');
    };
    lock('door', !state.solved.includes('gate'));
    lock('boothDoor', !state.solved.includes('console'));
    lock('sanctumDoor', !state.solved.includes('cipher'));
    $('.scene-backstage').classList.toggle('curtains-open', state.found.includes('curtains'));
  };
  const actions: Record<string, () => void> = {
    padlock: () => {
      if (state.solved.includes('gate')) { say([S.codeRight], [{ label: S.enterMaze, run: enterMaze }]); return; }
      say([S.tPadlock]); codeForm.hidden = false; codeInput.focus();
    },
    amp: () => say([fmt('tAmp')]),
    flyer: () => say([fmt('tFlyer')]),
    sigil: () => say([S.tSigil]),
    door: () => (state.solved.includes('gate') ? say([S.tDoorOpen], [{ label: S.enterMaze, run: enterMaze }]) : say([S.tDoorLocked])),
    curtains: () => say([S.tCurtains]),
    amps: () => {
      if (!state.items.includes('key')) { state.items.push('key'); say([S.tAmpsKey]); } else say([S.tAmpsEmpty]);
      updateInventory();
    },
    console: () => {
      if (state.solved.includes('console')) { say([S.tConsoleOpen], [{ label: S.enterBooth, run: () => goZone('booth') }]); return; }
      if (!state.items.includes('key')) { say([S.tConsoleNeed]); return; }
      state.solved.push('console'); unlock('booth');
      say([S.tConsoleOpen], [{ label: S.enterBooth, run: () => goZone('booth') }]);
    },
    notebook: () => openDlg('notebook'),
    ledger: () => openDlg('ledger'),
    boothDoor: () => (state.solved.includes('console') ? goZone('booth') : say([S.boothLocked])),
    sanctumDoor: () => (state.solved.includes('cipher') ? goZone('sanctum') : (say([S.sanctumLocked]), openDlg('cipher'))),
  };
  for (const [id, b] of spots) b.addEventListener('click', () => { clearPulse(); sound.click(); markFound(id); actions[id]?.(); renderSpots(); persist(); });
  codeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = codeInput.value.replace(/\D/g, '');
    if (v === String(F.code)) {
      state.solved.push('gate'); unlock('maze'); renderSpots(); updateInventory(); persist();
      say([S.codeRight], [{ label: S.enterMaze, run: enterMaze }]);
      spots.get('door')!.focus();
    } else { say([S.codeWrong]); codeInput.select(); }
  });

  /* ---------- satisfying finds: fly to the inventory, chime, vibration, progress, zone stamps ---------- */
  const invBtn = $('[data-open="inv"]');
  const buzz = (pattern: number | number[]) => { if (state.fx && state.vibrate && 'vibrate' in navigator) navigator.vibrate(pattern); };
  const bump = () => { invBtn.classList.remove('bump'); void invBtn.offsetWidth; invBtn.classList.add('bump'); };
  const fly = (from: HTMLElement, icon?: string) => {
    // effects off or reduced motion: no flight, the inventory button glows instead (gentler, same feedback)
    if (!state.fx || reduce) { bump(); return; }
    const a = from.getBoundingClientRect(), b = invBtn.getBoundingClientRect();
    const f = document.createElement('span');
    f.className = 'fly'; f.setAttribute('aria-hidden', 'true');
    f.textContent = icon ?? from.querySelector('.spot-icon')?.textContent ?? '✦';
    f.style.setProperty('--x0', `${a.left + a.width / 2}px`); f.style.setProperty('--y0', `${a.top + a.height / 2}px`);
    f.style.setProperty('--dx', `${b.left + b.width / 2 - (a.left + a.width / 2)}px`); f.style.setProperty('--dy', `${b.top + b.height / 2 - (a.top + a.height / 2)}px`);
    root.append(f);
    const done = () => { f.remove(); bump(); };
    f.addEventListener('animationend', done, { once: true });
    window.setTimeout(() => { if (f.isConnected) done(); }, 1500);
  };
  const renderProgress = () => {
    const hud = $('[data-hud-prog]');
    const cur = searchZones.includes(state.zone) ? zoneProgress(state, state.zone) : null;
    hud.hidden = !cur;
    if (cur) {
      const shown = document.createElement('span'); shown.setAttribute('aria-hidden', 'true'); shown.textContent = `🔍 ${cur.n}/${cur.total}`;
      const full = document.createElement('span'); full.className = 'vh'; full.textContent = fmt('progress', { n: cur.n, total: cur.total });
      hud.replaceChildren(shown, full);
    }
    for (const z of searchZones) {
      const p = zoneProgress(state, z);
      const sec = $(`[data-zone="${z}"]`);
      sec.querySelector('[data-zone-prog]')!.textContent = fmt('progress', { n: p.n, total: p.total });
      const stamp = sec.querySelector<HTMLElement>('[data-stamp]');
      if (stamp) stamp.hidden = !state.solved.includes(`done-${z}`);
    }
  };
  function found(from: HTMLElement, icon?: string) {
    fly(from, icon);
    sound.chime();
    buzz(15);
    const z = state.zone;
    const p = zoneProgress(state, z);
    if (searchZones.includes(z) && p.n === p.total && !state.solved.includes(`done-${z}`)) {
      state.solved.push(`done-${z}`);
      window.setTimeout(() => {
        sound.stamp(); buzz([20, 60, 30]);
        const stamp = $(`[data-zone="${z}"] [data-stamp]`);
        stamp.hidden = false; stamp.classList.remove('slam'); void stamp.offsetWidth; stamp.classList.add('slam');
        live.textContent = fmt('zoneDone', { zone: fmt(zoneById.get(z)!.name) });
      }, 700);
    }
    renderProgress();
  }

  /* ---------- the yard's signal lamp blinks the gate code for those who watch ---------- */
  const signalBtn = $<HTMLButtonElement>('[data-signal]');
  signalBtn.style.setProperty('--x', `${signal.x}%`); signalBtn.style.setProperty('--y', `${signal.y}%`);
  const bulb = $('.signal-bulb', signalBtn);
  const pattern = signalPattern(String(F.code));
  let blinkAt = 0, blinkTimer = 0;
  const blink = () => {
    window.clearTimeout(blinkTimer);
    const yard = $('[data-zone="yard"]');
    if (yard.hidden || document.hidden) { bulb.classList.remove('on'); blinkTimer = window.setTimeout(blink, 1000); return; }
    const [on, ms] = pattern[blinkAt % pattern.length];
    blinkAt++;
    bulb.classList.toggle('on', on);
    // effects off / reduced motion: the same code, blinking slower and softer (nothing hidden)
    blinkTimer = window.setTimeout(blink, state.fx && !reduce ? ms : ms * 2);
  };
  blink();
  signalBtn.addEventListener('click', () => { sound.click(); say([S.tSignal]); });

  /* ---------- today's note on the maze wall: facts from src/content and lines from hooks.json only ---------- */
  const notes = JSON.parse($('[data-notes]').dataset.notes || '[]') as DailyNote[];
  $('[data-note]').addEventListener('click', () => {
    const n = noteOfDay(notes, new Date());
    if (!n) return;
    sound.click();
    say([S.noteIntro, n.kind === 'line' ? fmt('noteLyric', { line: n.text, song: n.song ?? '' }) : n.text]);
  });

  /* ---------- empty space answers quietly ---------- */
  let emptyIx = 0;
  for (const area of $$('[data-scene], [data-board]')) area.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button, a, input')) return;
    const w = area.closest('[data-zone]')?.querySelector<HTMLElement>('[data-whisper]');
    if (!w) return;
    w.textContent = fmt(emptyLines[emptyIx++ % emptyLines.length]);
    w.classList.remove('show'); void w.offsetWidth; w.classList.add('show');
  });

  /* ---------- sanctum cipher ---------- */
  const cipherForm = $<HTMLFormElement>('[data-cipher]');
  cipherForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(cipherForm);
    const msg = $('[data-cipher-msg]', cipherForm);
    if (data.get('word') === world.cipher.answer && data.get('song') === world.cipher.song) {
      state.solved.push('cipher'); unlock('sanctum'); renderSpots(); persist();
      msg.textContent = S.cipherRight;
      window.setTimeout(() => { dialogs.get('cipher')!.close(); say([S.cipherRight], [{ label: S.enterSanctum, run: () => goZone('sanctum') }]); }, 600);
    } else msg.textContent = S.cipherWrong;
  });

  /* ---------- objective: one line saying what to do next ---------- */
  function objective(): string {
    const z = state.zone;
    const relicsLeft = state.relics.length < relicsNeeded;
    const relics = fmt('oRelics', { n: state.relics.length, total: relicsNeeded });
    if (z === 'yard') {
      if (state.solved.includes('gate')) return S.oDoor;
      const n = ['amp', 'flyer', 'sigil'].filter((id) => state.found.includes(id)).length;
      return n < 3 ? fmt('oDigits', { n }) : S.oCode;
    }
    if (z === 'maze') return state.clues.length < maze.cluesNeeded ? fmt('oClues', { n: state.clues.length, need: maze.cluesNeeded }) : S.oStage;
    if (z === 'backstage') {
      if (!state.items.includes('key')) return S.oKey;
      if (!state.solved.includes('console')) return S.oConsole;
      if (!state.solved.includes('cipher')) return S.oCipher;
      return relicsLeft ? relics : S.oDone;
    }
    if (z === 'booth') return S.oBooth;
    return relicsLeft ? relics : S.oDone;
  }
  function renderObjective() {
    const el = pal.querySelector(`[data-zone="${state.zone}"] [data-objective]`);
    if (el) el.textContent = objective();
  }

  /* ---------- hints: a ladder per goal: nudge (text) → glow on the area → reveal; never a dead end ---------- */
  const clearPulse = () => { for (const b of spots.values()) b.classList.remove('pulse'); };
  const nextSpot = (): string | null => {
    if (state.zone === 'yard') {
      if (state.solved.includes('gate')) return 'door';
      return ['amp', 'flyer', 'sigil', 'padlock'].find((id) => !state.found.includes(id)) ?? 'padlock';
    }
    if (state.zone === 'backstage') {
      if (!state.items.includes('key')) return 'amps';
      if (!state.solved.includes('console')) return 'console';
      if (!state.found.includes('notebook')) return 'notebook';
      if (!state.solved.includes('cipher')) return 'sanctumDoor';
      return null;
    }
    return null;
  };
  let ladder = { key: '', level: 0 };
  const spotName = (id: string) => spots.get(id)?.querySelector('.spot-label')?.textContent ?? id;
  const giveHint = () => {
    const z = zoneById.get(state.zone)!;
    const inMaze = state.zone === 'maze';
    const spot = inMaze ? null : nextSpot();
    const key = `${state.zone}:${inMaze ? mazeCtl?.target() ?? '' : spot ?? ''}`;
    clearPulse(); mazeCtl?.clearPulse();
    if (!inMaze && !spot) { say([fmt(z.hint)]); return; }
    ladder = ladder.key === key ? { key, level: Math.min(ladder.level + 1, 3) } : { key, level: 1 };
    const lines = [ladder.level === 1 ? fmt(z.hint) : S.hintGlow];
    let dir: string | null = null;
    if (ladder.level >= 2) { if (inMaze) dir = mazeCtl?.hint() ?? null; else spots.get(spot!)?.classList.add('pulse'); }
    if (ladder.level === 3) {
      const digits = ['amp', 'flyer', 'sigil'].every((id) => state.found.includes(id));
      if (inMaze) lines.push(dir ? fmt('hintWay', { dir: S[`go${dir.toUpperCase()}`] }) : S.hintMaze);
      else if (spot === 'padlock' && digits && !state.solved.includes('gate')) lines.push(fmt('hintCode', { code: String(F.code) }));
      else if (spot === 'sanctumDoor') lines.push(fmt('hintCipher', { start: world.cipher.start, word: world.cipher.answer, song: world.cipher.title }));
      else lines.push(fmt('hintReveal', { thing: spotName(spot!) }));
      if (spot) spots.get(spot)?.focus({ preventScroll: true });
    }
    lines.push(fmt('hintLevel', { n: ladder.level }));
    say(lines);
  };
  $('[data-hint]').addEventListener('click', giveHint);

  /* ---------- keyboard: ? help, H hint, M map, I inventory ---------- */
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !$('[data-intro]').hidden) return;
    if ((e.target as Element).closest('input, textarea, select, dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (e.key === '?') { e.preventDefault(); openDlg('keys'); }
    else if (k === 'h') { e.preventDefault(); giveHint(); }
    else if (k === 'm') { e.preventDefault(); openDlg('map'); }
    else if (k === 'i') { e.preventDefault(); openDlg('inv'); }
  });

  /* ---------- reset ---------- */
  $('[data-reset-yes]').addEventListener('click', () => {
    const keep = { fx: state.fx, text: state.text, ambience: state.ambience, sound: state.sound, tone: state.tone, muted: state.muted, vibrate: state.vibrate, size: state.size };
    clearAll();
    state = { ...load(!reduce), ...keep };
    dialogs.get('reset')!.close();
    persist();
    location.reload();
  });

  /* ---------- Stage 0: Rust Gate intro ---------- */
  const intro = $('[data-intro]');
  let welcomeBack = '';
  const endIntro = () => {
    if (intro.hidden) return;
    intro.hidden = true; intro.classList.remove('run');
    markIntroSeen();
    for (const el of behindIntro) el.inert = false;
    document.removeEventListener('keydown', introKey, true);
    goZone(state.zone === 'gate' ? 'yard' : state.zone);
    if (welcomeBack) { say([welcomeBack, fmt(zoneById.get(state.zone)!.hint)]); welcomeBack = ''; }
  };
  // Esc = the way out (to the website); Space/Enter = into the Palace, except on the link and the tick box
  const introKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); location.assign(exitHref); return; }
    if ((e.key === ' ' || e.key === 'Enter') && !(e.target as Element).closest('a, input, label')) { e.preventDefault(); gesture(); endIntro(); }
  };
  // while the intro shows, the game behind it is out of the tab order (the intro holds its own way out)
  const behindIntro = [...root.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.matches('[data-intro], h1, [data-live], dialog, audio'));
  const continueBox = $('[data-continue]');
  const playIntro = () => {
    for (const z of $$('[data-zone]')) z.hidden = true;
    const pct = totalProgress(state);
    continueBox.hidden = !(pct > 0 || state.open.length > 2);
    $('[data-continue-line]').textContent = fmt('continueLine', { zone: fmt(zoneById.get(state.zone === 'gate' ? 'yard' : state.zone)!.name), pct });
    for (const el of behindIntro) el.inert = true;
    intro.hidden = false;
    intro.classList.remove('run');
    void intro.offsetWidth;
    intro.classList.add('run');
    $('[data-skip]').focus();
    document.addEventListener('keydown', introKey, true);
  };
  // a tap anywhere enters the Palace, except on the way out and the "straight to the website" tick box
  intro.addEventListener('click', (e) => { if ((e.target as Element).closest('a, label, input')) return; gesture(); endIntro(); });

  /* ---------- boot ---------- */
  mazeCtl = createMaze(root, state, { S, fmt, say, save: persist, clueText, playHook: () => { void deck.play('killer-maze'); }, openBackstage: enterBackstage, updateInventory, found, tap: () => sound.click(), epilogue: () => { sound.chime(); openDlg('epilogue'); } });
  applySettings(); applySize(); syncSound(); renderSpots(); updateInventory(); renderProgress(); renderObjective();
  if (introSeen()) goZone(state.zone === 'gate' ? 'yard' : state.zone, false);
  else {
    // a new session: count the visit; someone coming back is noticed once they are through the gate
    const back = state.visits > 0 && (state.found.length > 0 || state.open.length > 2);
    state.visits++; persist();
    if (back) welcomeBack = fmt(returnLines[(state.visits - 2) % returnLines.length]);
    playIntro();
  }
};
