// 🧩 Music templates (AS-3, admin UI). Pick one of the 11 recipes, a band song, an aspect and your own clips/photos;
// the hive builds a BD316 timeline (templates-core.mjs → docs/plans/timeline-schema.md), shows the storyboard with its
// beat-lock score, and saves it through POST /api/fans/admin/timeline (the server validates; nothing invalid is stored).
// Lyrics come from /tools/clipper/hooks.json (built from the band's sheets in content-lyrics/), never typed here.
// Rendering to MP4 is AS-3 part 2 (through the Hook Reel engine). Nothing is uploaded: clips stay on this device
// (local://<file name> in the timeline) until the band exports or queues the result.
import { TEMPLATES, ASPECTS, build, variants, beatShare } from './templates-core.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
if ($('tp-box')) {
  let hooks = {}, chosen = TEMPLATES[0].id, files = [], last = null;
  const msg = (t) => { $('tp-msg').textContent = t; };

  // template chips: one 44 px button per recipe, aria-pressed shows the choice
  for (const T of TEMPLATES) {
    const b = el('button', `${T.n}. ${T.label}`, 'ghost'); b.type = 'button'; b.dataset.id = T.id;
    b.setAttribute('aria-pressed', String(T.id === chosen));
    b.addEventListener('click', () => {
      chosen = T.id;
      for (const x of $('tp-list').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.id === chosen));
      $('tp-note').textContent = T.note; $('tp-aspect').value = T.aspect;
    });
    $('tp-list').append(b);
  }
  $('tp-note').textContent = TEMPLATES[0].note;
  for (const a of Object.keys(ASPECTS)) { const o = el('option', a); o.value = a; $('tp-aspect').append(o); }
  $('tp-aspect').value = TEMPLATES[0].aspect;

  fetch('/tools/clipper/hooks.json').then((r) => r.json()).then((d) => {
    hooks = d;
    for (const k of Object.keys(d).filter((k) => !k.startsWith('_'))) { const o = el('option', k.replace(/-/g, ' ')); o.value = k; $('tp-song').append(o); }
  }).catch(() => msg('Could not load the band songs (hooks.json).'));

  const addFiles = (list) => {
    for (const f of list) if (/^(video|image)\//.test(f.type)) files.push({ name: f.name.replace(/[^\w.-]+/g, '-'), kind: f.type.startsWith('image/') ? 'still' : 'broll', file: f });
    $('tp-files-msg').textContent = files.length ? `${files.length} clip(s) and photo(s): ${files.map((f) => f.name).join(', ').slice(0, 160)}` : '';
  };
  $('tp-files').addEventListener('change', (e) => addFiles(e.target.files));
  const drop = $('tp-drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });

  // beats: an even grid from the song tempo until the beat tracker lands (AS-4); measured BPMs (brain repo study)
  const BPM = { 'killer-maze': 161.5, cornucopium: 99.4, 'gray-gatz-be': 86.1, 'insurrexion-mania': 117.5 };
  const input = () => {
    const song = $('tp-song').value, h = hooks[song];
    if (!h) throw new Error('Pick a band song first.');
    const bpm = BPM[song] || 120;
    return {
      song, aspect: $('tp-aspect').value, date: $('tp-date').value.trim().slice(0, 20) || undefined,
      master: { drive: '', duration: (h.at || 0) + 60 }, masterUrl: `local://masters/${String(h.audio || `${song}.flac`).replace(/[^\w. -]+/g, '')}`,
      hook: { at: h.at, dur: h.dur, lines: h.lines || [], words: h.words || [] },
      beats: Array.from({ length: 600 }, (_, i) => +(i * 60 / bpm).toFixed(3)),
      clips: files.map((f) => ({ url: `local://gallery/${f.name}`, kind: f.kind, duration: 30 })),
    };
  };
  const fixMaster = (doc, url) => {   // the band's master lives on DIP's PC/Drive; local:// is the schema's door for it
    const a1 = doc.tracks.children.find((t) => /^A1/.test(t.name));
    a1.children[0].media_reference.target_url = url;
    delete doc.metadata.bd316.master.drive;
    return doc;
  };
  const show = (docs) => {
    const box = $('tp-out'); box.replaceChildren();
    for (const doc of docs) {
      const m = doc.metadata.bd316, fps = m.canvas.fps;
      const card = el('div', null, 'tp-card');
      const v1 = doc.tracks.children.find((t) => /^V1/.test(t.name)).children;
      const t1 = doc.tracks.children.find((t) => /^T1/.test(t.name));
      card.append(el('h4', `${doc.name}`), el('p', `${m.canvas.w}×${m.canvas.h} · ${(m.sections[0].end).toFixed(1)} s · ${v1.length} shots · ${Math.round(beatShare(doc) * 100)} % of cuts on the beat`, 'small'));
      const ol = el('ol', null, 'tp-shots small');
      let t = 0;
      for (const c of v1) { const d = c.source_range.duration.value / fps; ol.append(el('li', `${t.toFixed(2)} s · ${d.toFixed(2)} s · ${c.media_reference.target_url.replace(/^local:\/\/gallery\//, '')}${(c.metadata.bd316.fx || []).length ? ` · ${c.metadata.bd316.fx.join(', ')}` : ''}`)); t += d; }
      card.append(ol);
      if (t1) card.append(el('p', `Lyrics: ${t1.children.filter((c) => c.OTIO_SCHEMA === 'Clip.1').map((c) => c.metadata.bd316.text).join(' / ')}`, 'small muted'));
      box.append(card);
    }
  };

  $('tp-build').addEventListener('click', () => {
    try {
      if (!files.length) throw new Error('Add at least one clip or photo first.');
      const inp = input();
      last = (chosen === 'ab-variants' ? variants(inp) : [build(chosen, inp)]).map((d) => fixMaster(d, inp.masterUrl));
      show(last); $('tp-save').disabled = false; $('tp-dl').disabled = false;
      msg(`Built ${last.length} timeline${last.length > 1 ? 's' : ''}. Save to keep it in the hive, or download the timeline file.`);
    } catch (e) { last = null; $('tp-save').disabled = true; $('tp-dl').disabled = true; msg(`❌ ${e.message}`); }
  });
  $('tp-dl').addEventListener('click', () => {
    if (!last) return;
    const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(last.length > 1 ? last : last[0], null, 1)], { type: 'application/json' }));
    a.download = `${last[0].name}.otio.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('tp-save').addEventListener('click', async () => {
    if (!last) return;
    $('tp-save').disabled = true; msg('Saving…');
    const ids = [], errors = [];
    for (const doc of last) {
      const r = await fetch('/api/fans/admin/timeline', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${window.bd316AdminKey || ''}` }, body: JSON.stringify({ doc }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.id) ids.push(d.id); else errors.push(...(d.errors || [d.error || `HTTP ${r.status}`]));
    }
    $('tp-save').disabled = false;
    msg(errors.length ? `❌ The server refused it: ${errors.slice(0, 3).join(' · ')}` : `✅ Saved in the hive: ${ids.join(', ')}`);
  });
}
