// 🧭 Admin menu: the long admin page grouped into 5 categories, each section folded into a card that opens on tap,
// and a keyword search over every tool (titles, contents and plain-word aliases: "lyrics", "upload", "token" …).
// Pure parts (categoryOf, search) live in menu-core.mjs and are unit-tested; this file only wires the page.
import { CATEGORIES, categoryOf, search, aliasesOf } from './menu-core.mjs';

const panel = document.getElementById('panel');
const bar = document.getElementById('jump');
if (panel && bar) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };

  // 1) wrap every <h2> and what follows it (up to the next h2 / the dock) into a card
  const cards = [];
  for (const h of [...panel.querySelectorAll(':scope > h2')]) {
    const card = el('section', 'adm-card'); const body = el('div', 'adm-body');
    if (!h.id) h.id = `sec-${cards.length}`;
    const title = h.textContent.trim();
    card.dataset.cat = categoryOf(h.id, title);
    card.dataset.sec = h.id;
    h.before(card);
    let n = h.nextSibling; // everything after the heading, up to the next heading / the dock
    while (n && !(n.nodeType === 1 && (n.tagName === 'H2' || n.id === 'studio-dock'))) { const next = n.nextSibling; body.append(n); n = next; }
    const btn = el('button', 'adm-toggle'); btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', `${h.id}-body`);
    body.id = `${h.id}-body`; body.hidden = true;
    btn.append(...h.childNodes); h.append(btn);
    card.append(h, body);
    cards.push({ card, h, body, btn, title, text: () => body.textContent, aliases: aliasesOf(h.id, title) });
    btn.addEventListener('click', () => setOpen(cards.find((c) => c.btn === btn), btn.getAttribute('aria-expanded') !== 'true', true));
  }
  const openSet = new Set(JSON.parse(store.get('bd316-admin-open') || '[]'));
  function setOpen(c, open, save) {
    c.btn.setAttribute('aria-expanded', String(open)); c.body.hidden = !open; c.card.classList.toggle('open', open);
    if (save) { if (open) openSet.add(c.h.id); else openSet.delete(c.h.id); store.set('bd316-admin-open', JSON.stringify([...openSet])); }
  }

  // 2) the bar: search + category tabs
  bar.replaceChildren();
  bar.classList.add('adm-menu');
  const q = el('input', 'adm-search'); q.type = 'search'; q.id = 'adm-search'; q.placeholder = '🔎 Search tools: reel, lyrics, upload, token…'; q.setAttribute('aria-label', 'Search the admin tools'); q.autocomplete = 'off'; q.enterKeyHint = 'search';
  const tabs = el('div', 'adm-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Categories');
  const count = el('p', 'adm-count small'); count.setAttribute('role', 'status'); count.id = 'adm-count';
  for (const c of [{ id: 'all', label: 'All', icon: '☰' }, ...CATEGORIES]) {
    const b = el('button', 'adm-tab'); b.type = 'button'; b.dataset.cat = c.id; b.setAttribute('role', 'tab');
    b.append(el('span', null, c.icon), document.createTextNode(` ${c.label}`));
    b.addEventListener('click', () => { q.value = ''; show(c.id); });
    tabs.append(b);
  }
  bar.append(q, tabs, count);

  let cat = store.get('bd316-admin-cat') || 'create';
  function show(c) {
    cat = c; store.set('bd316-admin-cat', c);
    for (const b of tabs.children) b.setAttribute('aria-selected', String(b.dataset.cat === c));
    let n = 0;
    for (const x of cards) { const on = c === 'all' || x.card.dataset.cat === c; x.card.hidden = !on; if (on) { n++; setOpen(x, openSet.has(x.h.id), false); } }
    count.textContent = c === 'all' ? `${n} tools` : `${n} tools in ${CATEGORIES.find((k) => k.id === c)?.label}`;
  }
  function runSearch() {
    const term = q.value.trim();
    if (!term) { show(cat); return; }
    const hits = new Set(search(term, cards.map((x) => ({ id: x.h.id, title: x.title, aliases: x.aliases, text: x.text() }))));
    for (const b of tabs.children) b.setAttribute('aria-selected', 'false');
    for (const x of cards) { const on = hits.has(x.h.id); x.card.hidden = !on; setOpen(x, on, false); }
    count.textContent = hits.size ? `${hits.size} tool${hits.size > 1 ? 's' : ''} match “${term}”` : `Nothing matches “${term}”. Try another word, or tap a category.`;
  }
  let t = 0;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(runSearch, 120); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; runSearch(); } });

  // 3) links to a section (#reel, the phone dock, the gallery tray) open its category and card
  function reveal(id) {
    const target = document.getElementById(id); if (!target) return false;
    const c = cards.find((x) => x.card.contains(target)); if (!c) return false;
    if (c.card.hidden) { q.value = ''; show(c.card.dataset.cat); }
    setOpen(c, true, true);
    return true;
  }
  const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); if (id && reveal(id)) document.getElementById(id).scrollIntoView({ block: 'start' }); };
  window.addEventListener('hashchange', fromHash);
  document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href^="#"]'); if (a && a.getAttribute('href').length > 1) reveal(decodeURIComponent(a.getAttribute('href').slice(1))); }, true);

  show(cat);
  if (location.hash) fromHash();
  // tests and tools: open everything (keeps the page usable as one long list when needed)
  window.AdminMenu = { reveal, show, openAll: () => { q.value = ''; show('all'); for (const x of cards) setOpen(x, true, false); }, cards: () => cards.map((x) => ({ id: x.h.id, cat: x.card.dataset.cat, title: x.title })) };
}
