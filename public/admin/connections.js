// 🔌 Connections hub (HC-3, docs/plans/hive-connectors.md): one row per platform with the truth about posting there.
// Source 1, when the hive's own connectors are deployed (HC-1, announced by GET /api/fans/admin/studio → oauth: true): GET /api/fans/admin/oauth/status →
//   { platforms: [{ id, connected, handle?, expires?, audit?: 'inbox'|'private'|'public', configured?, lastPost?: { ok, at, error? } }] }
//   and POST /api/fans/admin/oauth/<id>/start → { url } (opens the platform's login), POST …/<id>/disconnect → { ok }.
// Source 2, until then: the hive's own health report + the last result per platform in the Studio queue (GET /api/fans/admin/studio).
// Pure helpers are exported for tests (tests/connections.test.mjs).
export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', icon: '📸' },
  { id: 'facebook', label: 'Facebook', icon: '📘' },
  { id: 'tiktok', label: 'TikTok', icon: '🎵', hive: true },
  { id: 'youtube', label: 'YouTube', icon: '▶️', hive: true },
  { id: 'threads', label: 'Threads', icon: '🧵' },
  { id: 'bluesky', label: 'Bluesky', icon: '🦋' },
  { id: 'x', label: 'X', icon: '✖️' },
];
const AUDIT = { inbox: 'TikTok inbox: you publish each video in the app (2 taps) until TikTok approves AI-Hive', private: 'uploads stay private until the platform audit passes', public: 'public posting approved' };

// last result per platform from the Studio queue: newest attempt wins; a Metricool hand-off is NOT proof of a post
export function lastResults(list = []) {
  const out = {};
  for (const it of list) for (const [p, r] of Object.entries(it.results || {})) {
    if (!r || typeof r !== 'object') continue;
    const at = Date.parse(r.at || it.when || 0) || 0;
    if (!out[p] || at > out[p].t) out[p] = { t: at, ok: r.ok === true && !r.metricool, viaMetricool: !!r.metricool, error: r.error || null };
  }
  return out;
}

// one row's state from either source: 'ok' | 'fix' | 'off'
export function rowState(p, { oauth, health, last }) {
  const o = oauth?.find((x) => x.id === p.id);
  if (o) {
    const st = o.connected ? (o.lastPost && o.lastPost.ok === false ? 'fix' : 'ok') : 'off';
    return { state: st, who: o.handle ? `@${String(o.handle).replace(/^@/, '')}` : '', detail: o.connected ? (o.audit ? AUDIT[o.audit] || '' : '') : (o.configured === false ? 'App keys missing: paste them in 🔑 Connections and keys first.' : 'Not connected yet.'), error: o.lastPost?.ok === false ? o.lastPost.error || 'last post failed' : '', canConnect: o.configured !== false };
  }
  const h = health?.[p.id], l = last?.[p.id];
  if (p.hive) {
    const via = l?.viaMetricool ? ' The last hand-off went to Metricool, which shows it as "scheduled" even when Metricool refuses it.' : '';
    return { state: 'off', who: '', detail: `Not connected to the hive yet: waiting for the AI-Hive ${p.label} app (create it, paste its keys).${via}`, error: '', canConnect: false };
  }
  if (!h) return { state: l?.ok ? 'ok' : 'off', who: '', detail: l?.ok ? 'Last post went out.' : 'No status yet.', error: l && !l.ok ? l.error || '' : '', canConnect: false };
  return { state: h.ok ? (l && l.ok === false && l.error ? 'fix' : 'ok') : 'fix', who: h.who || '', detail: h.ok ? '' : h.fix || '', error: h.ok ? (l && l.ok === false ? l.error || '' : '') : h.error || '', canConnect: false };
}

// ---------- browser ----------
if (typeof document !== 'undefined' && document.getElementById('conn-box')) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const auth = () => ({ Authorization: `Bearer ${window.bd316AdminKey || ''}` });
  const ago = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  async function load() {
    $('conn-msg').textContent = 'Checking every platform…';
    let oauth = null, health = null, list = [];
    let hasOauth = false;
    try { const d = await (await fetch('/api/fans/admin/studio', { headers: auth() })).json(); health = d.health?.report || null; list = d.list || []; hasOauth = d.oauth === true; } catch { /* offline */ }
    // the hive connectors announce themselves with studio.oauth === true (HC-1); never call a route that is not there
    if (hasOauth) { try { const r = await fetch('/api/fans/admin/oauth/status', { headers: auth() }); if (r.ok) oauth = (await r.json()).platforms || null; } catch { /* keep the health view */ } }
    const last = lastResults(list);
    const box = $('conn-list'); box.replaceChildren();
    let ok = 0;
    for (const p of PLATFORMS) {
      const s = rowState(p, { oauth, health, last });
      if (s.state === 'ok') ok++;
      const row = el('div', `conn-row ${s.state}`); row.dataset.platform = p.id;
      const head = el('div', 'conn-head');
      head.append(el('span', 'conn-name', `${p.icon} ${p.label}`), el('span', `conn-pill ${s.state}`, s.state === 'ok' ? '✅ Posting' : s.state === 'fix' ? '⚠️ Needs a fix' : '⏳ Not connected'));
      row.append(head);
      if (s.who) row.append(el('p', 'small', s.who));
      if (s.detail) row.append(el('p', 'small muted', s.detail));
      if (s.error) row.append(el('p', 'small conn-err', `Last error: ${s.error}`));
      if (last[p.id]?.t) row.append(el('p', 'small muted', `Last attempt ${ago(last[p.id].t)}`));
      if (oauth) {
        const o = oauth.find((x) => x.id === p.id);
        const b = el('button', 'ghost', o?.connected ? 'Reconnect' : 'Connect'); b.type = 'button'; b.disabled = !s.canConnect;
        b.addEventListener('click', async () => { const r = await fetch(`/api/fans/admin/oauth/${p.id}/start`, { method: 'POST', headers: auth() }); const d = await r.json().catch(() => ({})); if (d.url) location.href = d.url; else $('conn-msg').textContent = d.error || 'Could not start the login.'; });
        row.append(b);
        if (o?.connected) { const x = el('button', 'ghost', 'Disconnect'); x.type = 'button'; x.addEventListener('click', async () => { if (!confirm(`Disconnect ${p.label}? Posts stop going there until you connect again.`)) return; await fetch(`/api/fans/admin/oauth/${p.id}/disconnect`, { method: 'POST', headers: auth() }); load(); }); row.append(x); }
      }
      box.append(row);
    }
    $('conn-msg').textContent = `${ok} of ${PLATFORMS.length} platforms posting now.${oauth ? '' : ' (The hive’s own TikTok/YouTube connectors are not deployed yet.)'}`;
  }
  $('conn-refresh').addEventListener('click', load);
  const panel = $('panel');
  const start = () => load();
  if (panel && panel.hidden) new MutationObserver((_, ob) => { if (!panel.hidden) { ob.disconnect(); start(); } }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
  else start();
  window.HiveConnections = { load };
}
