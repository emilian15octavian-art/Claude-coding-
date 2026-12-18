// 🧩 Music templates (AS-3, admin UI). Pick one of the 11 recipes, a band song, an aspect and your own clips/photos;
// the hive builds a BD316 timeline (templates-core.mjs → docs/plans/timeline-schema.md), shows the storyboard with its
// beat-lock score, and saves it through POST /api/fans/admin/timeline (the server validates; nothing invalid is stored).
// Lyrics come from /tools/clipper/hooks.json (built from the band's sheets in content-lyrics/), never typed here.
// Render: 🎬 Open in Hook Reel studio hands the shots, song window and lyric lines to reel.js (window.HookReel.load). Nothing is uploaded: clips stay on this device
// (local://<file name> in the timeline) until the band exports or queues the result.
import { TEMPLATES, ASPECTS, build, variants, beatShare } from './templates-core.mjs';
import { viralCheck } from './viral-core.mjs';

const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
if ($('tp-box')) {
  let hooks = {}, chosen = TEMPLATES[0].id, files = [], last = null;
  const msg = (t) => { $('tp-msg').textContent = t; };

  // template chips: one 44 px button per recipe, aria-pressed shows the choice
  for (const T of TEMPLATES) {
    const slots = T.kind === 'image' ? `${Math.min(10, Math.floor(T.len / 1.5))} cards` : `${Math.round(T.len / T.shot)} shots`;
    const b = el('button', null, 'ghost tp-card-btn'); b.type = 'button'; b.dataset.id = T.id;
    b.append(el('span', `${T.n}. ${T.label}`), el('span', `${T.len} s · ${T.aspect} · ${slots} + 1 audio hook · 🔥 10/10 tested`, 'tp-badges'));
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
      song, aspect: $('tp-aspect').value, date: $('tp-date').value.trim().slice(0, 20) || undefined, pov: $('tp-pov')?.value.trim().slice(0, 80) || undefined,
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
      const T = TEMPLATES.find((x) => x.id === m.template);
      const vc = viralCheck(doc, { beatShare, beatLock: T?.beatLock });
      const vp = el('p', `🔥 Viral check ${vc.score}/${vc.max}${vc.pass ? ': every structure rule passes (hook, pacing, beat, readable text, loop).' : ''}`, `small tp-viral${vc.pass ? ' ok' : ''}`);
      card.append(vp);
      if (!vc.pass) { const ul = el('ul', null, 'small'); for (const c of vc.checks.filter((x) => !x.ok)) ul.append(el('li', `✖ ${c.label}: ${c.why}`)); card.append(ul); }
      if (t1) card.append(el('p', `Lyrics: ${t1.children.filter((c) => c.OTIO_SCHEMA === 'Clip.1').map((c) => c.metadata.bd316.text).join(' / ')}`, 'small muted'));
      box.append(card);
    }
  };

  $('tp-build').addEventListener('click', () => {
    try {
      if (!files.length) throw new Error('Add at least one clip or photo first.');
      const inp = input();
      last = (chosen === 'ab-variants' ? variants(inp) : [build(chosen, inp)]).map((d) => fixMaster(d, inp.masterUrl));
      show(last); $('tp-save').disabled = false; $('tp-dl').disabled = false; $('tp-reel').disabled = false;
      msg(`Built ${last.length} timeline${last.length > 1 ? 's' : ''}. Save to keep it in the hive, or download the timeline file.`);
    } catch (e) { last = null; $('tp-save').disabled = true; $('tp-dl').disabled = true; $('tp-reel').disabled = true; msg(`❌ ${e.message}`); }
  });
  // timeline → Hook Reel studio (render): V1 shots with their exact lengths, the song window, T1 lyric lines
  const toReel = (doc) => {
    const m = doc.metadata.bd316, fps = m.canvas.fps, tr = (n) => doc.tracks.children.find((t) => t.name.startsWith(n));
    const byName = new Map(files.map((f) => [`local://gallery/${f.name}`, f.file]));
    const shots = tr('V1').children.filter((c) => c.OTIO_SCHEMA === 'Clip.1').map((c) => {
      const file = byName.get(c.media_reference.target_url);
      if (!file) throw new Error(`The clip ${c.media_reference.target_url.replace('local://gallery/', '')} is no longer in the list; add it again.`);
      return { file, kind: file.type.startsWith('image/') ? 'image' : 'video', from: c.source_range.start_time.value / fps, dur: c.source_range.duration.value / fps };
    });
    const lyrics = []; let t = 0;
    for (const c of tr('T1')?.children || []) {
      const d = c.source_range.duration.value / fps;
      // a stacked block (two sheet lines sung fast) becomes two Reel rows: the second line takes over half-way
      if (c.OTIO_SCHEMA === 'Clip.1') String(c.metadata.bd316.text).split('\n').forEach((text, i, all) => lyrics.push({ t: +(t + (d * i) / all.length).toFixed(2), text }));
      t += d;
    }
    const a1 = tr('A1').children[0].source_range;
    const fmt = Object.entries(ASPECTS).find(([, [w, h]]) => w === m.canvas.w && h === m.canvas.h)?.[0];
    return { shots, song: m.song, start: a1.start_time.value / fps, len: a1.duration.value / fps, lyrics, format: fmt, motion: ['karaoke', 'pop', 'typewriter', 'bounce'].find((m) => (tr('T1')?.children || []).some((c) => (c.metadata?.bd316?.fx || []).includes(m))) || 'fade', split: !!tr('V2') };
  };
  $('tp-reel').addEventListener('click', () => {
    try {
      if (!last) throw new Error('Build a template first.');
      if (!window.HookReel) throw new Error('The Hook Reel studio did not load.');
      const job = toReel(last[0]);
      window.HookReel.load(job);
      msg(job.split ? 'Opened in the Hook Reel studio (split-screen renders the main screen for now; the second screen comes with the timeline editor).' : `Opened in the Hook Reel studio${last.length > 1 ? ' (version 1 of 3)' : ''}: add the song master there and press 🎬 Make the reel.`);
      $('reel')?.scrollIntoView({ block: 'start' });
    } catch (e) { msg(`❌ ${e.message}`); }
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
