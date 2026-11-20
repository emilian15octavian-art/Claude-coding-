/* Desktop comfort for the arcade (computer with a mouse and a wide screen; phones are unchanged):
   1. each game canvas fills the space it has while keeping its exact proportions (--ar), so clicks and aiming map 1:1;
   2. the keyboard/mouse part of each game's controls is shown as keycaps above the game, so it is clear how to play. */
(() => {
  const desktop = matchMedia('(pointer: fine) and (min-width: 64rem)');
  for (const c of document.querySelectorAll('canvas[data-canvas]')) {
    const w = +c.getAttribute('width'), h = +c.getAttribute('height');
    if (w > 0 && h > 0) c.style.setProperty('--ar', String(w / h));
  }
  const keycaps = (txt) => {
    const p = document.createElement('p'); p.className = 'pc-keys';
    const b = document.createElement('b'); b.textContent = '⌨️ On a computer: '; p.append(b);
    // keep the words, turn key names into keycaps: arrows, Space, single letters, Esc/Enter
    for (const part of txt.split(/(\s+|,|\/|\(|\))/)) {
      if (/^(←|→|↑|↓|Space|Enter|Esc|[A-Z])$/.test(part)) { const k = document.createElement('kbd'); k.textContent = part; p.append(k); }
      else p.append(document.createTextNode(part));
    }
    return p;
  };
  const build = () => {
    if (!desktop.matches || document.querySelector('.pc-keys')) return;
    for (const panel of document.querySelectorAll('.panel')) {
      const keys = panel.querySelector('.keys'); if (!keys) continue;
      const pc = keys.textContent.split('·').map((s) => s.trim()).find((s) => /keyboard|mouse/i.test(s));
      if (!pc) continue;
      const line = keycaps(pc.replace(/^(phone or mouse|keyboard|or)\s*:?\s*/i, '').replace(/^or\s+/i, ''));
      const stage = panel.querySelector('.stage');
      (stage || keys).before(line);
    }
  };
  build();
  desktop.addEventListener?.('change', build);
})();
