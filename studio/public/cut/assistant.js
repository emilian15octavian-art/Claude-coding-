// AI team: one helper per step of the edit, A to Z. Every bot works offline with rules built from
// BD316's own videos and brand rules; when an LLM is reachable (the PC's Ollama through the PC
// worker, or any OpenAI-compatible endpoint the user sets) the writing bots ask it for fresher copy.
// A bot returns { say: [lines], actions: [{ label, run }] }; the editor shows them as cards.
import { layout } from './timeline.js';
import { roleOf } from './autoedit.js';
import { ARMY, audit, autoFix, loadSpeller, scoreOf } from './qa.js';
import { getBrand, brandText } from './brand.js';

const HOOK_BANK = [
  'When your prayers need distortion', 'Faith doesn\'t have to whisper.', 'Play this at the gym and tell me you didn\'t lift heavier',
  'Your playlist needed this.', 'POV: worship hits different with a breakdown', 'Romanian Christian metal. Made after day jobs.',
  'Turn it up. Then turn it up again.', 'This riff was written at 2 AM after a 10-hour shift', 'Headphones on. Trust me.',
  'Two guys, one van, zero excuses.', 'Psalm 150 said praise Him with loud cymbals.', 'Wait for the drop.',
];
const whoFor = (b = getBrand()) => (b.name ? `${b.name}${b.about ? `, ${b.about}` : ''}` : 'a music artist');

// ---------- LLM bridge (optional) ----------
export async function llm(system, user, { pc } = {}) {
  const url = localStorage.getItem('llmUrl'), key = localStorage.getItem('llmKey'), model = localStorage.getItem('llmModel') || 'gpt-4o-mini';
  try {
    if (url) {
      const r = await fetch(`${url.replace(/\/$/, '')}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) },
        body: JSON.stringify({ model, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }), signal: AbortSignal.timeout(40000) });
      if (r.ok) return JSON.parse((await r.json()).choices?.[0]?.message?.content || 'null');
    }
    if (pc?.base && pc.tok) {
      const r = await fetch(`${pc.base}/api/ai/chat`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${pc.tok}` }, body: JSON.stringify({ system, user }), signal: AbortSignal.timeout(50000) });
      if (r.ok) return await r.json();
    }
  } catch (e) { console.warn('LLM unavailable', e.message); }
  return null;
}
export const llmLabel = (pc) => (localStorage.getItem('llmUrl') ? 'online AI' : pc?.base ? 'PC AI (Ollama)' : 'offline rules');

const pick = (arr, n, seed = Date.now()) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(((Math.sin(seed + i) + 1) / 2) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const songOf = (P) => { const a = P.audio.find((x) => x.kind === 'music'); return a ? P.media[a.media] : null; };
/** Director's choice of template for a project's media + song. */
export function recommendTemplate(P) {
  const song = songOf(P); const vids = Object.values(P.media).filter((m) => m.kind === 'video');
  const total = vids.reduce((a, m) => a + (m.duration || 0), 0); const vertical = vids.filter((m) => m.h > m.w).length >= vids.length / 2;
  if (!song) return vids.length ? { id: 'bd-vlog', why: 'there is no song, so it keeps the clips\' own sound' } : { id: 'bd-slideshow', why: 'photos only: a beat slideshow' };
  if (vertical && total < 120) return { id: 'bd-signature-short', why: 'vertical phone clips suit your 13-second launch reel style' };
  return { id: 'bd-signature', why: 'a full song with several performance clips looks like your official videos' };
}
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** api: { P, before, commit, openPanel, toast, reEdit(templateId), setFilter(id), addText(o), doExport, reframe, pc, templates } */
export const BOTS = [
  { id: 'director', icon: '🎬', name: 'Director', job: 'Picks the best template for your footage and song, edits in phases',
    run(api) {
      const { P } = api; const song = songOf(P); const vids = Object.values(P.media).filter((m) => m.kind === 'video');
      const total = vids.reduce((a, m) => a + (m.duration || 0), 0); const vertical = vids.filter((m) => m.h > m.w).length >= vids.length / 2;
      const broll = Object.values(P.media).filter((m) => (m.kind === 'video' || m.kind === 'image') && roleOf(m) === 'broll').length;
      const { id, why } = recommendTemplate(P);
      const t = api.templates.find((x) => x.id === id);
      return { say: [`${vids.length} clips (${Math.round(total)} s of footage), ${broll} marked as B-roll${song ? `, song ${song.name} at ${song.analysis?.bpm || '?'} BPM` : ', no song'}.`, `Best fit: ${t?.name}, because ${why}.`, broll ? 'B-roll goes into the intro, the break and about 1 in 5 verse cuts.' : 'Tip: mark cutaway shots as B-roll (B-roll bot) so the break and intro use them.'],
        actions: [{ label: `Re-edit as ${t?.name}`, run: () => api.reEdit(id) }, { label: 'Re-edit as Launch Reel 14 s', run: () => api.reEdit('bd-signature-short') }, { label: 'Director style: Performance Classic (full song)', run: () => api.reEdit('ds-performance') }, { label: 'Retention short: Curiosity Gap 20 s', run: () => api.reEdit('rt-curiosity') }] };
    } },
  { id: 'hooks', icon: '✍️', name: 'Hook writer', job: 'Writes 5 scroll-stopping first lines in your brand voice',
    async run(api) {
      const { P } = api; const song = songOf(P)?.name?.replace(/\.[a-z0-9]+$/i, '') || 'the new single';
      const ai = await llm(`You write short-video hooks for ${whoFor()}. Hooks: max 9 words, true, no fake numbers, no clickbait lies. Reply JSON {"hooks":[5 strings]}.`, `Song: ${song}. Footage: ${Object.keys(P.media).length} clips.`, api);
      const B = getBrand(); const bank = B.mode === 'bd316' ? HOOK_BANK : [...new Set(HOOK_BANK.map((x) => brandText(x, B)).filter((x) => !/Romanian|Psalm|worship|day jobs|Two guys/i.test(x)).concat(['Wait for the drop.', 'Headphones on. Trust me.', 'Your playlist needed this.', 'Turn it up. Then turn it up again.', 'POV: you found your new favourite song', 'Save this for later.']))];
      const hooks = (ai?.hooks?.length ? ai.hooks : pick(bank, 5)).slice(0, 5);
      return { say: [`Hooks for ${song} (${ai ? llmLabel(api.pc) : B.mode === 'bd316' ? 'BD316 hook bank' : 'hook bank'}):`], actions: hooks.map((hk) => ({ label: hk, run: () => api.setHook(hk) })) };
    } },
  { id: 'lyrics', icon: '🎤', name: 'Lyrics', job: 'Puts every lyric line on the bars in your yellow lyric style',
    run(api) {
      const n = api.P.text.filter((t) => /lyric/.test(t.style)).length;
      return { say: [n ? `${n} lyric lines are on the timeline.` : 'No lyrics yet.', 'Paste the lyrics (one line per bar). For word-exact timing from the vocals, run Whisper on the PC (PC Pro AI).'], actions: [{ label: 'Paste lyrics', run: () => api.openPanel('lyrics') }, { label: 'Use BD316 lyric style on all lyrics', run: () => { api.before(); for (const t of api.P.text) if (/lyric/.test(t.style)) { t.style = 'bd-lyric'; t.y = 0.93; t.custom = {}; } api.commit('Lyric style: BD316 yellow line'); } }] };
    } },
  { id: 'colour', icon: '🎨', name: 'Colour', job: 'Reads your footage brightness and picks the matching look',
    run(api) {
      const vids = Object.values(api.P.media).filter((m) => m.samples?.length);
      const b = avg(vids.flatMap((m) => m.samples.map((s) => s.bright)));
      const look = !vids.length ? 'bd-night' : b < 0.28 ? 'bd-night' : b > 0.55 ? 'bd-teal' : 'moody';
      const names = { 'bd-night': 'BD316 Night (Cornucopium)', 'bd-teal': 'BD316 Teal Duo (Insurrexion)', moody: 'Urban Moody' };
      return { say: [vids.length ? `Average brightness ${(b * 100).toFixed(0)}%: ${b < 0.28 ? 'night footage' : b > 0.55 ? 'bright daylight' : 'mixed light'}.` : 'No video samples yet.', `Suggested look: ${names[look]}.`],
        actions: [{ label: `Apply ${names[look]}`, run: () => api.setFilter(look) }, { label: 'Apply BD316 Night', run: () => api.setFilter('bd-night') }, { label: 'Apply BD316 Teal Duo', run: () => api.setFilter('bd-teal') }, { label: 'Open all filters', run: () => api.openPanel('filters') }] };
    } },
  { id: 'sound', icon: '🔊', name: 'Sound design', job: 'Riser before the drop, impact on it, whooshes on transitions',
    run(api) {
      const { P } = api; const L = layout(P); const drops = (P.beats?.downbeats || []).filter((_, i) => i % 8 === 0 && i > 0).slice(0, 3);
      const trs = P.video.map((c, i) => (c.transition?.name && c.transition.name !== 'cut' ? L.starts[i + 1] - (c.transition.dur || 0) / 2 : null)).filter((x) => x != null);
      return { say: [`${P.audio.filter((a) => a.kind === 'sfx').length} sound effects now. ${trs.length} transitions, ${drops.length} big moments found.`],
        actions: [{ label: 'Add the full SFX pass', run: () => { api.before(); const add = (sfx, t, vol) => t >= 0 && t < L.duration && P.audio.push({ id: `a${Math.random().toString(36).slice(2, 8)}`, kind: 'sfx', sfx, start: +t.toFixed(3), vol });
          for (const t of drops) { add('riser', t - 2.5, 0.45); add('impact', t, 0.7); } for (const t of trs.slice(0, 24)) add('whoosh', t - 0.15, 0.35); api.commit('SFX pass added'); } }, { label: 'Browse sounds', run: () => api.openPanel('audio') }] };
    } },
  { id: 'broll', icon: '🌫️', name: 'B-roll', job: 'Sorts performance vs cutaway shots so phases use the right footage',
    run(api) {
      const vis = Object.values(api.P.media).filter((m) => m.kind === 'video' || m.kind === 'image');
      const br = vis.filter((m) => roleOf(m) === 'broll');
      const low = vis.filter((m) => m.kind === 'video' && avg((m.samples || []).map((s) => s.motion)) < 0.012);
      return { say: [`${br.length} of ${vis.length} files count as B-roll (photos, and names with "broll"/"cutaway").`, low.length ? `${low.length} calm clips look like B-roll (little movement).` : 'Tap a clip, then "B-roll" in its menu to mark it by hand.'],
        actions: [low.length ? { label: `Mark the ${low.length} calm clips as B-roll`, run: () => { api.before(); for (const m of low) m.role = 'broll'; api.commit('B-roll marked: re-edit with Director to use it'); } } : null, { label: 'Mark every clip as performance', run: () => { api.before(); for (const m of vis) m.role = 'perf'; api.commit('All performance'); } }].filter(Boolean) };
    } },
  { id: 'reframe', icon: '🎯', name: 'Reframe', job: 'Finds faces and keeps them in frame for 9:16, 1:1 and 16:9',
    run(api) { const P = api.P; const vis = Object.values(P.media).filter((m) => m.kind === 'video' || m.kind === 'image'); const withT = vis.filter((m) => m.track?.length).length;
      return { say: [`Faces and people were found in ${withT}/${vis.length} clips at import (MediaPipe face + person detection, on the phone).`, P.keepInFrame === false ? 'Keep-in-frame is OFF for this video.' : 'Keep-in-frame is ON: every frame, every ratio, every zoom/shake/punch and your own moves keep the subject inside the frame.', 'Clip menu → Follow subject turns it off for one clip when you want a free crop.'], actions: [{ label: 'Scan clips for faces now', run: () => api.reframe() }, ...['9:16', '1:1', '16:9', '4:5'].map((a) => ({ label: `Switch to ${a}`, run: () => { api.before(); api.P.aspect = a; api.commit(`Format ${a}`); api.resize(); } }))] }; } },
  { id: 'qa', icon: '🛡', name: 'QA army', job: `${ARMY.length} bots check colour, spelling, grammar, edit mistakes, sound and viral rules, and auto-fix them`,
    async run(api) {
      const ctx = await qaContext(); const issues = audit(api.P, ctx); const fixable = issues.filter((x) => x.fix);
      const areas = ['colour', 'text', 'edit', 'audio', 'brand', 'viral'];
      const say = [`Score ${scoreOf(issues)}/100 · ${issues.length ? `${issues.length} finding(s), ${fixable.length} auto-fixable` : 'nothing to fix: ready to post'}${ctx.speller ? '' : ' · spell-check off (dictionary not loaded)'}`,
        ...areas.flatMap((a) => { const xs = issues.filter((x) => x.area === a); return xs.length ? [`— ${a.toUpperCase()} —`, ...xs.map((x) => `${x.fix ? '🔧' : x.sev === 'tip' ? '💡' : '⚠️'} ${x.icon} ${x.name}: ${x.msg}`)] : []; })];
      const acts = [...new Set(issues.map((x) => x.act).filter(Boolean))];
      return { say, actions: [
        ...(fixable.length ? [{ label: `🔧 Auto-fix all (${fixable.length})`, run: () => { api.before(); const r = autoFix(api.P, ctx); api.commit(`QA army fixed ${r.fixed.length} · score ${r.score}/100`); api.runBot('qa'); } }] : []),
        ...acts.map((a) => (a === 'reedit-short' ? { label: 'Cut a 14 s launch reel', run: () => api.reEdit('bd-signature-short') } : a === 'reframe' ? { label: 'Scan clips for faces', run: () => api.reframe() } : { label: a === 'hooks' ? 'Write hooks' : 'Write caption', run: () => api.runBot(a) })),
      ] };
    } },
  { id: 'panel', icon: '⚖️', name: 'Review panel', job: '5 critics (hook, visual, sound, brand, first-time viewer) review blind, then argue; contested points first',
    async run(api) {
      const { runPanel, CRITICS } = await import('./panel.js'); const ctx = await qaContext(); const issues = audit(api.P, ctx);
      const ask = llmLabel(api.pc) === 'offline rules' ? null : (sys, user) => llm(sys, user, api);
      const r = await runPanel(api.P, issues, ask, { seed: Date.now() % 1000 + 1 });
      const name = (id) => { const c = CRITICS.find((x) => x.id === id); return c ? `${c.icon} ${c.name}` : id; };
      const tag = { contested: '⚔️ CONTESTED', agreed: '✅ agreed', single: '•', rejected: '✖ rejected' };
      const say = [`${r.ai ? 'AI critics' : 'Offline critics (built on the QA army)'} · ${r.findings.length} finding(s) · ${r.findings.filter((f) => f.status === 'contested').length} contested · ${r.findings.filter((f) => f.status === 'agreed').length} agreed`,
        ...(r.findings.length ? r.findings.slice(0, 14).map((f) => `${tag[f.status]} ${name(f.by)}: ${f.text}${f.positions.length ? ` (${f.positions.map((p) => `${name(p.by)} ${p.label.toLowerCase()}${p.note ? `: ${p.note}` : ''}`).join('; ')})` : ''}`) : ['Nobody found a problem: ready to post.'])];
      const fixable = issues.filter((x) => x.fix);
      return { say, actions: [...(fixable.length ? [{ label: `🔧 Let the QA army fix ${fixable.length}`, run: () => { api.before(); const x = autoFix(api.P, ctx); api.commit(`QA army fixed ${x.fixed.length} · score ${x.score}/100`); api.runBot('panel'); } }] : []), { label: 'Run the panel again', run: () => api.runBot('panel') }] };
    } },
  { id: 'caption', icon: '#️⃣', name: 'Caption', job: 'Caption, hashtags and the site line for every platform',
    async run(api) {
      const { P } = api; const song = songOf(P)?.name?.replace(/\.[a-z0-9]+$/i, '') || 'the new single';
      const B = getBrand(); const ai = await llm(`Write a short Instagram/TikTok caption for ${whoFor(B)}. True facts only, 1-2 lines, 1 question to drive comments. JSON {"caption":"..."}`, `Song: ${song}`, api);
      const base = ai?.caption || `${song} 🔥 Which part hit hardest? 👇`;
      // long videos: YouTube chapters (0:00 Intro, 1:12 Chorus 1...) from the edit's sections
      const ch = P.chapters?.length > 2 ? `\n\nChapters:\n${P.chapters.map((c) => c.label).join('\n')}` : '';
      const cap = `${base}${B.site ? `\n\nFull song: ${B.site}` : ''}${ch}\n${pick(B.tags, Math.min(6, B.tags.length)).join(' ')}`;
      return { say: [cap, 'If the video uses AI-made footage, add "Made with AI" when posting.'], actions: [{ label: 'Use this caption', run: () => { api.before(); P.caption = cap; api.commit('Caption saved: shown after export'); } }, { label: 'Copy', run: () => navigator.clipboard?.writeText(cap).then(() => api.toast('Copied')) }] };
    } },
  { id: 'publish', icon: '📅', name: 'Publish', job: 'Exports the right sizes and plans 3 posts a day, 4-5 h apart',
    run(api) {
      const now = new Date(); const slots = [11, 16, 20].map((hr) => { const d = new Date(now); d.setHours(hr, 0, 0, 0); if (d < now) d.setDate(d.getDate() + 1); return d; });
      return { say: ['Reels/TikTok/Shorts: 9:16 1080×1920. YouTube: 16:9. Feed: 4:5 or 1:1.', `Next slots: ${slots.map((d) => d.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })).join(' · ')}`, 'Posting goes through the site hive from the PC (PC Pro AI → Send to hive).'],
        actions: [{ label: 'Export 1080p now', run: () => api.doExport({ res: 1080, fps: 30, quality: 'high' }) }, { label: 'Export 4K', run: () => api.doExport({ res: 2160, fps: 30, quality: 'high' }) }] };
    } },
];
export const findBot = (id) => BOTS.find((b) => b.id === id);
/** Context for the QA army: speller (lazy, may be null offline-first install) + BD316 hooks/tags. */
export async function qaContext() { const B = getBrand(); return { speller: await loadSpeller().catch(() => null), hooks: HOOK_BANK, tags: B.tags.slice(0, 4) }; }
/** Silent pass before export: apply every safe fix. Returns { fixed, left, score }. */
export async function preflight(P) { return autoFix(P, await qaContext()); }
