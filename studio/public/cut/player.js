// Live preview: plays the timeline with hardware <video> elements, the GPU compositor and
// WebAudio (song + SFX + clip sound), clocked by the audio context so picture follows sound.
import { logoKey } from './brand.js';
import { Compositor } from './gl.js';
import { frameAt, layout, clipDur } from './timeline.js';
import { drawOverlays } from './overlay.js';
import { getBlob, audioBuffer } from './media.js';
import { sfxBuffer, isBuiltinSfx } from './sfx.js';
import { LOOKS, lutFromFn, parseCube } from './filters.js';
import { PipRenderer, needsGpu } from './pip.js';
import { drawSafeZones } from './textkit.js';
import { afxChain, hasAfx, voiceRanges, scheduleDuck } from './audiofx.js';

export class Player {
  constructor(out, { getProject, onTime, onState }) {
    this.out = out; this.ctx = out.getContext('2d');
    this.glc = document.createElement('canvas');
    this.comp = new Compositor(this.glc);
    this.pipR = new PipRenderer();
    this.getProject = getProject; this.onTime = onTime || (() => {}); this.onState = onState || (() => {});
    this.t = 0; this.playing = false; this.els = new Map(); this.urls = new Map(); this.images = new Map(); this.trProgs = new Map();
    this.ac = null; this.sources = []; this.boxes = {}; this.skipOverlay = null; this.raf = 0;
    const logo = new Image(); logo.src = 'brand/logo-white.png'; logo.onload = () => { this.images.set('logo', logo); this.draw(); };
  }
  setSize(w, h) { this.out.width = w; this.out.height = h; this.comp.resize(w, h); this.draw(); }
  addLut(id, cubeText) { try { const lut = parseCube(cubeText); this.comp.setLut(id, lut); this.pipR.setLut(id, lut); return true; } catch { return false; } }
  get duration() { const p = this.getProject(); return p ? layout(p).duration : 0; }

  async url(mediaId) { if (!this.urls.has(mediaId)) this.urls.set(mediaId, URL.createObjectURL(await getBlob(mediaId))); return this.urls.get(mediaId); }
  async element(mediaId, slot = 0) {
    const key = `${mediaId}#${slot}`; if (this.els.has(key)) return this.els.get(key);
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous'; v.muted = true;
    v.src = await this.url(mediaId); this.els.set(key, v);
    v.addEventListener('seeked', () => { if (!this.playing) this.draw(); });
    v.addEventListener('loadeddata', () => { if (!this.playing) this.draw(); });
    return v;
  }
  async image(mediaId) {
    if (this.images.has(mediaId)) return this.images.get(mediaId);
    const bmp = await createImageBitmap(await getBlob(mediaId)); this.images.set(mediaId, bmp); return bmp;
  }
  /** Make sure every media used by the project has its element/bitmap ready. */
  async prepare() {
    const p = this.getProject(); if (!p) return;
    await Promise.all(Object.values(p.media).map((m) => (m.kind === 'video' ? this.element(m.id) : m.kind === 'image' ? this.image(m.id) : null)));
    for (const s of p.stickers) { if (s.kind === 'image' && s.media) await this.image(s.media).catch(() => {}); if (s.kind === 'video' && s.media) await this.element(s.media, `p${s.id}`).catch(() => {}); }
    this.seek(this.t);
  }
  async transition(name) {
    if (this.trProgs.has(name)) return this.trProgs.get(name);
    const pr = this.comp.transitionProgram(name).catch(() => null); this.trProgs.set(name, pr);
    pr.then((x) => { this.trProgs.set(name, x); this.draw(); }); return pr;
  }

  /** Render the current time into the visible canvas. */
  draw(t = this.t) {
    const p = this.getProject(); if (!p) return; // editor closed while a frame was loading
    const W = this.out.width, H = this.out.height;
    const f = frameAt(p, t);
    const src = (layer, slot) => {
      if (!layer) return null;
      const m = p.media[layer.media]; if (!m) return null;
      if (m.kind === 'image') return this.images.get(m.id) || null;
      const v = this.els.get(`${m.id}#${slot}`) || this.els.get(`${m.id}#0`);
      return v && v.readyState >= 2 ? v : null;
    };
    if (!f.layers.length) this.comp.clear(null, [0.05, 0.05, 0.05]);
    else if (f.transition) {
      const pr = this.trProgs.get(f.transition.name);
      if (pr === undefined) this.transition(f.transition.name);
      this.comp.clear(0); this.comp.clear(1);
      const sameMedia = f.layers[0].media === f.layers[1].media;
      this.comp.drawSource(src(f.layers[0], 0), f.layers[0].params, 0);
      this.comp.drawSource(src(f.layers[1], sameMedia ? 1 : 0), f.layers[1].params, 1);
      this.comp.drawTransition(pr && !(pr instanceof Promise) ? pr : null, f.transition.progress, f.transition.params);
    } else { this.comp.clear(null, p.bg === 'blur' ? [0, 0, 0] : undefined); this.comp.drawSource(src(f.layers[0], 0), f.layers[0].params, null); }
    this.ctx.drawImage(this.glc, 0, 0, W, H);
    this.boxes = drawOverlays(this.ctx, W, H, p, t, this.images, { skip: this.skipOverlay, still: this.still, pip: (s, tt) => this.pipFrame(s, tt) });
    if (this.guides) drawSafeZones(this.ctx, W, H, p.aspect, this.guides);
  }

  pipFrame(s, t) {
    let src = null;
    if (s.kind === 'video') { const v = this.els.get(`${s.media}#p${s.id}`); if (!v) { this.element(s.media, `p${s.id}`); return null; } src = v.readyState >= 2 ? v : null; }
    else if (s.kind === 'logo') { const k = logoKey(s); src = this.images.get(k) || null; if (!src && s.src && !this.images.has(`${k}#loading`)) { this.images.set(`${k}#loading`, 1); const im = new Image(); im.onload = () => { this.images.set(k, im); this.draw(); }; im.src = s.src; } }
    else src = this.images.get(s.media) || null;
    if (!src) return null; return needsGpu(s) ? this.pipR.render(s, src, t) : src;
  }
  /** Overlay video layers: seek / play each one while it is on screen. */
  syncPips(t, playing) {
    const p = this.getProject(); if (!p) return;
    for (const s of p.stickers || []) {
      if (s.kind !== 'video') continue; const v = this.els.get(`${s.media}#p${s.id}`); if (!v) continue;
      const on = t >= s.start && t <= s.end && !s.hidden; const m = p.media[s.media];
      if (!on) { if (!v.paused) v.pause(); if (v._g) v._g.gain.value = 0; continue; }
      const want = Math.min((s.in || 0) + (t - s.start) * (s.speed || 1), (m?.duration || 1e9) - 0.04);
      if (playing) { if (Math.abs(v.playbackRate - (s.speed || 1)) > 0.01) v.playbackRate = s.speed || 1; if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want; if (v.paused) v.play().catch(() => {}); if (v._g) v._g.gain.value = s.vol ?? 0; }
      else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.02) v.currentTime = want; }
    }
  }
  /** Point each video element at the right source time (paused). */
  syncElements(t, { playing = false } = {}) {
    const p = this.getProject(); if (!p) return; const f = frameAt(p, t);
    const L = layout(p);
    // pre-roll the next clip so the cut is instant
    const nextIdx = f.layers.length ? Math.max(...f.layers.map((l) => l.idx)) + 1 : -1;
    if (playing && nextIdx > 0 && p.video[nextIdx] && L.starts[nextIdx] - t < 0.8) {
      const nc = p.video[nextIdx], el = this.els.get(`${nc.media}#0`);
      if (el && !f.layers.some((l) => l.media === nc.media) && Math.abs(el.currentTime - nc.in) > 0.1 && el.paused) el.currentTime = nc.in;
    }
    const sameMedia = f.layers.length === 2 && f.layers[0].media === f.layers[1].media;
    f.layers.forEach((l, k) => {
      const m = p.media[l.media]; if (!m || m.kind !== 'video') return;
      const slot = sameMedia && k === 1 ? 1 : 0;
      let v = this.els.get(`${m.id}#${slot}`);
      if (!v) { this.element(m.id, slot); return; }
      const want = Math.min(l.srcT, (m.duration || 1e9) - 0.04);
      if (playing && !l.clip.freeze && !l.clip.reverse) {
        const c = l.clip, dur = clipDur(c), dv = 0.02, ramp = (x) => x; void ramp;
        const rate = Math.max(0.0625, Math.min(16, (c.out - c.in) / dur * (rampSlope(c, l.local / dur, dv))));
        if (Math.abs(v.playbackRate - rate) > 0.02) v.playbackRate = rate;
        if (Math.abs(v.currentTime - want) > 0.3) v.currentTime = want;
        if (v.paused) v.play().catch(() => {});
      } else { if (!v.paused) v.pause(); if (Math.abs(v.currentTime - want) > 0.02) v.currentTime = want; }
    });
    if (playing) for (const [key, v] of this.els) { const [id, slot] = key.split('#'); if (slot?.startsWith('p')) continue; if (!v.paused && !f.layers.some((l) => l.media === id)) v.pause(); }
    this.syncPips(t, playing);
  }

  /** For tests: every wired clip <video> feeds the current play's master (its own sound is audible). */
  clipSoundRouted() { let n = 0; for (const v of this.els.values()) { if (!v._g) continue; if (v._master !== this.master) return -1; n++; } return n; }

  seek(t) { this.t = Math.max(0, Math.min(t, this.duration)); if (this.playing) { this.pause(); this.play(); return; } this.syncElements(this.t); this.draw(); this.onTime(this.t); }

  async ensureAudio() { if (!this.ac) this.ac = new AudioContext({ latencyHint: 'interactive' }); if (this.ac.state === 'suspended') await this.ac.resume(); return this.ac; }

  async play() {
    if (this.playing) return; const p = this.getProject(); if (!p) return; if (this.t >= this.duration - 0.05) this.t = 0;
    const ac = await this.ensureAudio(); this.playing = true; this.onState(true);
    const t0 = this.t, at0 = ac.currentTime + 0.08; this.clock = { t0, at0 };
    const master = ac.createGain(); master.connect(ac.destination); this.master = master;
    const ducks = p.duck?.on ? voiceRanges(p, layout(p)) : [];
    for (const a of p.audio) {
      if (a.mute) continue;
      try {
        const buf = a.kind === 'sfx' && isBuiltinSfx(a.sfx) ? await sfxBuffer(a.sfx) : await audioBuffer(a.media || a.sfx);
        const inP = a.in || 0, outP = a.out ?? buf.duration, len = outP - inP, end = a.start + len;
        if (end <= t0) continue;
        const s = ac.createBufferSource(); s.buffer = buf; const g = ac.createGain(); g.gain.value = a.vol ?? 1;
        const when = at0 + Math.max(0, a.start - t0), off = inP + Math.max(0, t0 - a.start);
        if (a.fadeIn) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a.vol ?? 1, when + a.fadeIn); }
        if (a.fadeOut) { const fo = at0 + (end - t0) - a.fadeOut; if (fo > when) { g.gain.setValueAtTime(a.vol ?? 1, fo); g.gain.linearRampToValueAtTime(0, fo + a.fadeOut); } }
        let tail = s.connect(g);
        if (hasAfx(a)) { const ch = afxChain(ac, a.afx); tail.connect(ch.input); tail = ch.output; }
        if (a.kind === 'music' && ducks.length) { const dg = ac.createGain(); scheduleDuck(dg.gain, ducks, 1, p.duck.level ?? 0.3, at0, t0); tail = tail.connect(dg); }
        tail.connect(master); s.start(when, off, Math.max(0.01, outP - off)); this.sources.push(s);
      } catch (e) { console.warn('audio', e.message); }
    }
    // clip sound: route each <video> through a gain (unmuted only when its clip has volume)
    for (const [key, v] of this.els) {
      // a <video> can be wired into Web Audio only once; its gain is re-routed into each play's
      // master, so the clip's own sound (speech, live sound) is heard on every play, not only the first
      if (!v._g) { try { const src = ac.createMediaElementSource(v); v._g = ac.createGain(); src.connect(v._g); } catch (e) { console.warn('clip sound', e.message); } }
      if (v._g) { try { v._g.disconnect(); } catch { /* not connected yet */ } v._g.connect(master); v._master = master; }
      v.muted = false; void key;
    }
    const loop = () => {
      if (!this.playing) return;
      const t = this.clock.t0 + Math.max(0, ac.currentTime - this.clock.at0);
      if (t >= this.duration) { this.pause(); this.t = this.duration; this.draw(); this.onTime(this.t); return; }
      this.t = t; this.syncElements(t, { playing: true });
      const f = frameAt(p, t);
      for (const [key, v] of this.els) { if (!v._g || key.split('#')[1]?.startsWith('p')) continue; const l = f.layers.find((x) => `${x.media}#0` === key); v._g.gain.value = l ? (l.clip.vol ?? 1) * (l.params.opacity ?? 1) : 0; }
      this.draw(t); this.onTime(t); this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  pause() {
    if (!this.playing) return; this.playing = false; cancelAnimationFrame(this.raf);
    for (const s of this.sources) try { s.stop(); } catch { /* done */ }
    this.sources = []; this.master?.disconnect();
    for (const v of this.els.values()) v.pause();
    this.onState(false); this.syncElements(this.t); this.draw();
  }
  toggle() { return this.playing ? this.pause() : this.play(); }
  /** Audition one sound (Sounds panel). */
  async audition(id, blobId, offset = 0, dur = undefined) {
    const ac = await this.ensureAudio(); this.stopAudition();
    const buf = isBuiltinSfx(id) ? await sfxBuffer(id) : await audioBuffer(blobId || id);
    const s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.start(0, offset, dur); this.aud = s; return dur ?? buf.duration;
  }
  stopAudition() { try { this.aud?.stop(); } catch { /* */ } this.aud = null; }
  dispose() { this.pause(); for (const u of this.urls.values()) URL.revokeObjectURL(u); for (const v of this.els.values()) { v.removeAttribute('src'); v.load(); } this.els.clear(); this.urls.clear(); this.ac?.close(); }
}

// slope of the ramp curve at v (source progress per output progress)
import { rampFn } from './timeline.js';
function rampSlope(c, v, dv) { const f = rampFn(c.ramp); const a = Math.max(0, v - dv), b = Math.min(1, v + dv); return b > a ? (f(b) - f(a)) / (b - a) : 1; }
