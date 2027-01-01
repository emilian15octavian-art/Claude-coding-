/* Velvet & Strings Studio — audio engine.
   v5: track mixer (volume / pan / mute / solo / reverb send), sampled sound bank (FluidR3_GM subset, CC BY 3.0),
   synth voices (plucked string, keys, FM e-piano, pad, supersaw, bass, analog bass, formant voice), five drum kits,
   master 3-band EQ + compressor + limiter, reverb spaces, faster-than-real-time WAV bounce (OfflineAudioContext),
   event scheduler, mic tuner (pitchy / McLeod pitch method, autocorrelation fallback) and recorder. */
(function (root) {
  'use strict';
  const hz = m => (A.a4 || 440) * Math.pow(2, (m - 69) / 12);   // A4 reference is selectable (432 / 440 / 442)
  const TRACKS = ['chords', 'pad', 'bass', 'drums', 'lead', 'harmony'];
  const SUSTAIN = new Set(['strings', 'voice', 'synth', 'brass', 'lead']);
  const GROUP_GAIN = { keys: 0.55, guitar: 0.62, strings: 0.42, bass: 0.75, voice: 0.42, synth: 0.3, brass: 0.38, lead: 0.42 };
  const SPACES = { room: [1.1, 4.2, 0.22], plate: [1.7, 3.2, 0.3], hall: [2.6, 3.0, 0.32], cathedral: [4.2, 2.4, 0.34] };
  const CLASSIC_MIX = {
    chords: { inst: 'ks', vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.5 },
    pad: { inst: 'synthpad', vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.6 },
    bass: { inst: 'synthbass', vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.1 },
    drums: { inst: 'classic', vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.25 },
    lead: { inst: 'voice', vol: 0.8, pan: 0, mute: false, solo: false, rev: 0.6 },
    harmony: { inst: 'voice', vol: 0.75, pan: 0, mute: false, solo: false, rev: 0.6 },
    master: { low: 0, mid: 0, high: 0, space: 'hall' }
  };

  const A = {
    ctx: null, master: null, bus: null, verb: null, noise: null, ks: new Map(), banks: {}, manifest: null,
    playing: false, volume: 0.8, a4: 440, mix: JSON.parse(JSON.stringify(CLASSIC_MIX)), tracks: {}, curTrack: 'fx',
    TRACKS, CLASSIC_MIX,
    ensure() {
      if (!this.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext;
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.buildGraph(this.ctx);
        this.newBus();
      }
      if (this.ctx.state !== 'running' && this.ctx.resume) this.ctx.resume();
      return this.ctx;
    },
    /* master chain: master -> low shelf -> mid peak -> high shelf -> compressor -> limiter -> out; reverb returns into master */
    buildGraph(c) {
      this.master = c.createGain(); this.master.gain.value = this.volume * 0.9;
      const lo = c.createBiquadFilter(), mid = c.createBiquadFilter(), hi = c.createBiquadFilter();
      lo.type = 'lowshelf'; lo.frequency.value = 120; mid.type = 'peaking'; mid.frequency.value = 1500; mid.Q.value = 0.9; hi.type = 'highshelf'; hi.frequency.value = 6500;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -15; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
      this.master.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(comp); comp.connect(lim); lim.connect(c.destination);
      this.eq = { lo, mid, hi };
      this.verb = c.createConvolver(); this.verbGain = c.createGain(); this.verb.connect(this.verbGain); this.verbGain.connect(this.master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.applyMaster(c);
    },
    applyMaster(c) {
      c = c || this.ctx; if (!c || !this.eq) return;
      const m = this.mix.master || CLASSIC_MIX.master;
      this.eq.lo.gain.value = m.low || 0; this.eq.mid.gain.value = m.mid || 0; this.eq.hi.gain.value = m.high || 0;
      const sp = SPACES[m.space] || SPACES.hall;
      if (this.spaceName !== m.space || this.verbCtx !== c) {
        const len = Math.floor(c.sampleRate * sp[0]), ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, sp[1]); }
        this.verb.buffer = ir; this.spaceName = m.space; this.verbCtx = c;
      }
      this.verbGain.gain.value = sp[2];
    },
    /* every playback writes into a fresh bus with one strip per track; stopping disconnects it so scheduled notes go silent */
    newBus() {
      const c = this.ctx;
      this.bus = c.createGain(); this.bus.connect(this.master);
      this.busVerb = c.createGain(); this.busVerb.connect(this.verb);
      this.tracks = {};
      [...TRACKS, 'fx'].forEach(t => {
        const inp = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
        if (pan) { inp.connect(pan); pan.connect(this.bus); } else inp.connect(this.bus);
        this.tracks[t] = { in: inp, pan, rev: 0.5 };
      });
      this.applyMix();
    },
    killBus() {
      const b = this.bus, bv = this.busVerb, t = this.ctx.currentTime;
      b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(0, t + 0.06);
      bv.gain.setValueAtTime(bv.gain.value, t); bv.gain.linearRampToValueAtTime(0, t + 0.06);
      setTimeout(() => { try { b.disconnect(); bv.disconnect(); } catch (e) {} }, 120);
      this.newBus();
    },
    setMix(mix) { this.mix = mix || JSON.parse(JSON.stringify(CLASSIC_MIX)); if (this.ctx) { this.applyMix(); this.applyMaster(); } },
    applyMix() {
      const m = this.mix, anySolo = TRACKS.some(t => m[t] && m[t].solo);
      TRACKS.forEach(t => {
        const s = m[t] || CLASSIC_MIX[t], tr = this.tracks[t]; if (!tr) return;
        const audible = !s.mute && (!anySolo || s.solo);
        const g = audible ? (s.vol === undefined ? 0.8 : s.vol) * 1.25 : 0;
        if (this.ctx.currentTime > 0) tr.in.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02); else tr.in.gain.value = g;
        if (tr.pan) tr.pan.pan.value = s.pan || 0;
        tr.rev = s.rev === undefined ? 0.5 : s.rev;
      });
      if (this.tracks.fx) { this.tracks.fx.in.gain.value = 1; this.tracks.fx.rev = 0.5; }
    },
    setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v * 0.9, this.ctx.currentTime, 0.03); },
    out(node, wet) {
      const tr = this.tracks[this.curTrack] || this.tracks.fx;
      node.connect(tr.in);
      const w = (wet || 0) * tr.rev * 2;
      if (w > 0.001) { const g = this.ctx.createGain(); g.gain.value = w; node.connect(g); g.connect(this.busVerb); }
    },
    env(g, t, a, peak, d, sus, rel) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * sus), t + a + d);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + rel);
    },

    /* ---------- sampled sound bank ---------- */
    async loadManifest() {
      if (this.manifest) return this.manifest;
      if (!this.manifestP) this.manifestP = fetch('sounds/manifest.json').then(r => r.json()).then(j => (this.manifest = j.instruments)).catch(() => (this.manifest = {}));
      return this.manifestP;
    },
    async loadBank(id) {
      if (this.banks[id]) return this.banks[id].p;
      const bank = this.banks[id] = { ready: false, buf: new Map(), notes: [], group: 'keys' };
      bank.p = (async () => {
        const man = await this.loadManifest(), info = man[id];
        if (!info) throw new Error('unknown instrument ' + id);
        this.ensure();
        bank.group = info.group;
        await Promise.all(info.notes.map(async m => {
          const ab = await (await fetch('sounds/' + id + '/' + m + '.mp3')).arrayBuffer();
          const buf = await new Promise((res, rej) => { const p = this.ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });
          bank.buf.set(m, buf);
        }));
        bank.notes = [...bank.buf.keys()].sort((a, b) => a - b); bank.ready = true;
        return bank;
      })().catch(e => { delete this.banks[id]; throw e; });
      return bank.p;
    },
    isSample(id) { return !!(this.manifest && this.manifest[id]); },
    async preload(mix) {
      await this.loadManifest();
      const ids = new Set(TRACKS.map(t => mix && mix[t] && mix[t].inst).filter(id => this.isSample(id)));
      await Promise.all([...ids].map(id => this.loadBank(id).catch(() => null)));
    },
    sample(id, m, t, v, d, opts) {
      const bank = this.banks[id];
      if (!bank || !bank.ready) { if (!bank) this.loadBank(id).catch(() => {}); return false; }
      opts = opts || {};
      let n = bank.notes[0]; for (const x of bank.notes) if (Math.abs(x - m) < Math.abs(n - m)) n = x;
      const buf = bank.buf.get(n), rate = Math.pow(2, (m - n) / 12) * (this.a4 / 440), len = buf.duration / rate;
      const c = this.ctx, peak = v * (GROUP_GAIN[bank.group] || 0.5) * (opts.gain || 1);
      const sustain = SUSTAIN.has(bank.group) || opts.sustain;
      const att = opts.att !== undefined ? opts.att : sustain ? 0.04 : 0.003, rel = opts.rel || (sustain ? 0.35 : 0.25);
      const wet = opts.wet !== undefined ? opts.wet : sustain ? 0.7 : 0.3;
      const seg = (st, dur, fadeIn, last, offset) => {
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = buf; src.playbackRate.value = rate;
        src.connect(g); this.out(g, wet);
        g.gain.setValueAtTime(0.0001, st); g.gain.linearRampToValueAtTime(peak, st + Math.max(0.003, fadeIn));
        const end = st + dur;
        if (last) { g.gain.setValueAtTime(peak, Math.max(st + fadeIn, end)); g.gain.setTargetAtTime(0.0001, end, rel / 3); src.start(st, offset || 0); src.stop(end + rel * 2); }
        else { g.gain.setValueAtTime(peak, Math.max(st + fadeIn, end - 0.35)); g.gain.linearRampToValueAtTime(0.0001, end); src.start(st, offset || 0); src.stop(end + 0.02); }
      };
      if (!sustain) { seg(t, Math.min(d, len - 0.05), att, true, 0); return true; }
      if (d <= len - 0.3) { seg(t, d, att, true, 0); return true; }
      // long sustained notes: chain overlapping crossfaded segments, skipping the attack of later segments
      const offset = Math.min(0.35 * rate, buf.duration * 0.25), segLen = Math.max(0.6, (buf.duration - offset) / rate - 0.4);
      let st = t, first = true;
      for (let guard = 0; guard < 64 && st < t + d - 0.05; guard++) {
        const remain = t + d - st, last = remain <= segLen;
        seg(st, last ? remain : segLen, first ? att : 0.35, last, first ? 0 : offset);
        st += segLen - 0.35; first = false;
      }
      return true;
    },

    /* ---------- synth voices ---------- */
    ksBuffer(m, bright) {
      const key = m + (bright ? 'b' : '') + '@' + this.a4;
      if (this.ks.has(key)) return this.ks.get(key);
      const c = this.ctx, sr = c.sampleRate, f = hz(m);
      const N = Math.max(2, Math.round(sr / f)), dur = bright ? 1.8 : 2.4, len = Math.floor(sr * dur);
      const buf = c.createBuffer(1, len, sr), y = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < N; i++) { const r = Math.random() * 2 - 1; prev = bright ? r : (r + prev) * 0.5; y[i] = prev; }
      const s = Math.min(0.9992, 0.9975 + 0.0015 * Math.min(1, 220 / f));
      for (let i = N; i < len; i++) y[i] = s * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
      let peak = 0; for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
      const fade = Math.floor(sr * 0.05);
      for (let i = 0; i < len; i++) { y[i] /= peak || 1; if (i > len - fade) y[i] *= (len - i) / fade; }
      this.ks.set(key, buf);
      return buf;
    },
    string(m, t, v, d, bright) {
      const c = this.ctx, src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.ksBuffer(Math.round(m), bright);
      lp.type = 'lowpass'; lp.frequency.value = bright ? 6000 : 3800;
      g.gain.setValueAtTime(0.32 * v, t);
      if (d) { g.gain.setValueAtTime(0.32 * v, t + d * 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d * 1.4 + 0.25); }
      src.connect(lp); lp.connect(g); this.out(g, bright ? 0.35 : 0.22);
      src.start(t); src.stop(t + (d ? d * 1.4 + 0.3 : 2.4));
    },
    strum(ms, t, v, dir, d) {
      const order = dir === 'U' ? ms.slice().reverse() : ms, gap = dir === 'U' ? 0.011 : 0.016;
      order.forEach((m, i) => this.string(m, t + i * gap, v * (dir === 'U' ? 0.75 : 1) * (1 - i * 0.04), d));
    },
    keys(m, t, v, d) {
      const c = this.ctx, f = hz(m);
      const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), g2 = c.createGain();
      o1.type = 'triangle'; o1.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = 0.3;
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 8), t); lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + (d || 1));
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g);
      this.env(g, t, 0.005, 0.28 * v, 0.18, 0.35, d || 1);
      this.out(g, 0.4);
      const end = t + (d || 1) + 0.45; o1.start(t); o2.start(t); o1.stop(end); o2.stop(end);
    },
    /* two-operator FM electric piano (tine + body) */
    fmkeys(m, t, v, d) {
      const c = this.ctx, f = hz(m), car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      const tine = c.createOscillator(), tg = c.createGain();
      car.frequency.value = f; mod.frequency.value = f; tine.frequency.value = f * 14;
      mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.3, t + 0.9);
      tg.gain.setValueAtTime(0.05 * v, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      mod.connect(mg); mg.connect(car.frequency); car.connect(g); tine.connect(tg); tg.connect(g);
      this.env(g, t, 0.004, 0.3 * v, 0.6, 0.45, Math.max(0.4, d || 1));
      this.out(g, 0.45);
      const end = t + (d || 1) + 1.1; [car, mod, tine].forEach(o => { o.start(t); o.stop(end); });
    },
    pad(ms, t, v, d) {
      const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(650, t); lp.frequency.linearRampToValueAtTime(1700, t + d * 0.6); lp.Q.value = 0.7;
      lp.connect(g);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075 * v, t + Math.min(0.6, d * 0.3));
      g.gain.setValueAtTime(0.075 * v, t + d * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.5);
      this.out(g, 0.8);
      ms.forEach(m => [-7, 7].forEach(dt => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + d + 0.6); }));
    },
    /* seven detuned saws per note through a breathing low-pass */
    supersaw(ms, t, v, d) {
      const c = this.ctx, lp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + Math.min(1.5, d * 0.5));
      lfo.frequency.value = 0.25; lg.gain.value = 500; lfo.connect(lg); lg.connect(lp.frequency);
      lp.connect(g);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045 * v, t + Math.min(0.4, d * 0.3));
      g.gain.setValueAtTime(0.045 * v, t + d * 0.9); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.6);
      this.out(g, 0.75);
      ms.forEach(m => [-24, -14, -6, 0, 6, 14, 24].forEach(dt => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + d + 0.7); }));
      lfo.start(t); lfo.stop(t + d + 0.7);
    },
    bass(m, t, v, d) {
      const c = this.ctx, o = c.createOscillator(), s = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = hz(m); s.type = 'sine'; s.frequency.value = hz(m) / 2;
      lp.type = 'lowpass'; lp.frequency.value = 650;
      o.connect(lp); s.connect(lp); lp.connect(g);
      this.env(g, t, 0.008, 0.36 * v, 0.22, 0.55, Math.max(0.15, d));
      this.out(g, 0.03);
      const end = t + d + 0.45; o.start(t); s.start(t); o.stop(end); s.stop(end);
    },
    /* analog-style bass: saw + square sub through a resonant filter envelope */
    analog(m, t, v, d) {
      const c = this.ctx, o = c.createOscillator(), s = c.createOscillator(), sg = c.createGain(), lp = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = hz(m); s.type = 'square'; s.frequency.value = hz(m) / 2; sg.gain.value = 0.5;
      lp.type = 'lowpass'; lp.Q.value = 7; lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.25);
      o.connect(lp); s.connect(sg); sg.connect(lp); lp.connect(g);
      this.env(g, t, 0.004, 0.3 * v, 0.2, 0.6, Math.max(0.12, d));
      this.out(g, 0.04);
      const end = t + d + 0.4; o.start(t); s.start(t); o.stop(end); s.stop(end);
    },
    voice(m, t, v, d, choir) {
      const c = this.ctx, f = hz(m);
      const mk = (detune, amp) => {
        const o = c.createOscillator(), o2 = c.createOscillator(); o.type = 'sawtooth'; o2.type = 'triangle';
        o.frequency.value = f; o2.frequency.value = f; o.detune.value = detune; o2.detune.value = detune;
        const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5 + Math.random() * 0.6;
        lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.011, t + Math.min(0.6, d * 0.6));
        lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
        const mix = c.createGain(); const sg = c.createGain(); sg.gain.value = 0.55; o.connect(sg); sg.connect(mix); o2.connect(mix);
        const g = c.createGain();
        const F = choir ? [[350, 1, 5], [900, 0.45, 7], [2700, 0.12, 9]] : [[760, 1, 6], [1180, 0.55, 8], [2800, 0.2, 10]];
        F.forEach(([fr, a, q]) => { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q; const ag = c.createGain(); ag.gain.value = a; mix.connect(bp); bp.connect(ag); ag.connect(g); });
        const body = c.createBiquadFilter(); body.type = 'lowpass'; body.frequency.value = 850; const bg = c.createGain(); bg.gain.value = 0.3; mix.connect(body); body.connect(bg); bg.connect(g);
        const out = c.createGain();
        const att = Math.min(0.09, d * 0.3), rel = Math.min(0.2, d * 0.3);
        out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(amp * v, t + att);
        out.gain.setValueAtTime(amp * v, t + Math.max(att, d - rel)); out.gain.linearRampToValueAtTime(0.0001, t + d);
        g.connect(out); this.out(out, 0.85);
        [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + d + 0.05); });
      };
      if (choir) { mk(-7, 0.32); mk(8, 0.28); } else mk(0, 0.5);
    },

    /* ---------- drum kits ---------- */
    osc(type, f0, f1, t, dur, peak, wet, ramp) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + (ramp || dur * 0.4));
      g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); this.out(g, wet || 0); o.start(t); o.stop(t + dur + 0.02);
    },
    hit(t, v, type, freq, dur, wet, q, att) {
      const c = this.ctx, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      n.buffer = this.noise; f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      if (att) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + att); } else g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f); f.connect(g); this.out(g, wet); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
    },
    metal(t, v, dur) {   // 808-style metallic hat: six square partials
      const c = this.ctx, bp = c.createBiquadFilter(), hp = c.createBiquadFilter(), g = c.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 10000; hp.type = 'highpass'; hp.frequency.value = 7000;
      g.gain.setValueAtTime(0.12 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      bp.connect(hp); hp.connect(g); this.out(g, 0.05);
      [2, 3, 4.16, 5.43, 6.79, 8.21].forEach(r => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 40 * r; o.connect(bp); o.start(t); o.stop(t + dur + 0.02); });
    },
    kick(t, v, kit) {
      switch (kit) {
        case '808': this.osc('sine', 150, 45, t, 0.9, 0.95 * v, 0, 0.06); break;
        case 'acoustic': this.osc('sine', 95, 48, t, 0.38, 0.85 * v, 0.05, 0.07); this.hit(t, 0.18 * v, 'lowpass', 3000, 0.02); break;
        case 'brush': this.osc('sine', 75, 48, t, 0.28, 0.5 * v, 0.05, 0.06); break;
        case 'electro': this.osc('sine', 200, 52, t, 0.42, 0.95 * v, 0, 0.04); this.hit(t, 0.25 * v, 'highpass', 2500, 0.015); break;
        default: this.osc('sine', 140, 42, t, 0.32, 0.8 * v, 0, 0.14);
      }
    },
    snare(t, v, kit, brush) {
      if (brush || kit === 'brush') { this.hit(t, 0.22 * v, 'bandpass', 2600, 0.26, 0.2, 0.8, 0.03); return; }
      switch (kit) {
        case '808':   // clap: three quick bursts and a tail
          [0, 0.011, 0.023].forEach(o => this.hit(t + o, 0.28 * v, 'bandpass', 1200, 0.03, 0.2, 1.5));
          this.hit(t + 0.03, 0.22 * v, 'bandpass', 1100, 0.2, 0.3, 1.2); break;
        case 'acoustic':
          this.hit(t, 0.32 * v, 'bandpass', 3200, 0.24, 0.3, 0.7);
          this.osc('triangle', 190, 170, t, 0.12, 0.18 * v, 0.1); this.osc('sine', 330, 300, t, 0.08, 0.1 * v, 0.1); break;
        case 'electro':
          this.hit(t, 0.34 * v, 'highpass', 1800, 0.18, 0.25); this.osc('triangle', 230, 180, t, 0.09, 0.2 * v, 0.1); break;
        default:
          this.hit(t, 0.3 * v, 'bandpass', 1900, 0.17, 0.25);
          this.osc('triangle', 190, 0, t, 0.09, 0.17 * v);
      }
    },
    hat(t, v, kit) {
      switch (kit) {
        case '808': this.metal(t, v, 0.05); break;
        case 'acoustic': this.hit(t, 0.1 * v, 'bandpass', 9000, 0.06, 0.08, 1); break;
        case 'brush': this.hit(t, 0.05 * v, 'highpass', 6000, 0.08, 0.1, 0, 0.01); break;
        case 'electro': this.hit(t, 0.1 * v, 'highpass', 9000, 0.03); break;
        default: this.hit(t, 0.085 * v, 'highpass', 7500, 0.045, 0);
      }
    },
    click(t, acc) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'square'; o.frequency.value = acc ? 1600 : 1000;
      g.gain.setValueAtTime(acc ? 0.15 : 0.085, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      o.connect(g); this.out(g, 0); o.start(t); o.stop(t + 0.05);
    },

    /* ---------- event routing: event kind -> track -> chosen instrument ---------- */
    trackOf(e) {
      switch (e.k) {
        case 'pluck': case 'strum': case 'keys': case 'lead': return 'chords';
        case 'pad': return 'pad';
        case 'bass': return 'bass';
        case 'kick': case 'snare': case 'hat': return 'drums';
        case 'voice': return e.part ? 'harmony' : 'lead';
        default: return 'fx';
      }
    },
    fire(e, t, spb) {
      const d = (e.d || 0.5) * spb, tr = this.trackOf(e);
      this.curTrack = tr;
      const inst = tr === 'fx' ? null : (this.mix[tr] || CLASSIC_MIX[tr]).inst;
      const samp = inst && this.isSample(inst);
      switch (e.k) {
        case 'pluck':
          if (samp && this.sample(inst, e.m, t, e.v, d)) break;
          if (inst === 'fmkeys') this.fmkeys(e.m, t, e.v, d); else if (inst === 'synthkeys') this.keys(e.m, t, e.v, d); else this.string(e.m, t, e.v, d);
          break;
        case 'strum': {
          const order = e.dir === 'U' ? e.ms.slice().reverse() : e.ms, gap = e.dir === 'U' ? 0.011 : 0.016;
          if (samp && this.banks[inst] && this.banks[inst].ready) { order.forEach((m, i) => this.sample(inst, m, t + i * gap, e.v * 0.8 * (e.dir === 'U' ? 0.75 : 1) * (1 - i * 0.04), d)); break; }
          if (inst === 'fmkeys' || inst === 'synthkeys') { e.ms.forEach(m => inst === 'fmkeys' ? this.fmkeys(m, t, e.v * 0.6, d) : this.keys(m, t, e.v * 0.6, d)); break; }
          if (samp) this.loadBank(inst).catch(() => {});
          this.strum(e.ms, t, e.v, e.dir, d); break;
        }
        case 'keys':
          if (samp && this.sample(inst, e.m, t, e.v, d)) break;
          if (inst === 'fmkeys') this.fmkeys(e.m, t, e.v, d); else this.keys(e.m, t, e.v, d);
          break;
        case 'lead':
          if (samp && this.sample(inst, e.m, t, e.v * 1.1, d)) break;
          if (inst === 'fmkeys') this.fmkeys(e.m, t, e.v, d); else this.string(e.m, t, e.v * 1.2, d, true);
          break;
        case 'pad':
          if (inst === 'off') break;
          if (samp && this.banks[inst] && this.banks[inst].ready) { e.ms.forEach(m => this.sample(inst, m, t, e.v * 0.7, d, { att: 0.25, sustain: true, wet: 0.8 })); break; }
          if (samp) this.loadBank(inst).catch(() => {});
          if (inst === 'supersaw') this.supersaw(e.ms, t, e.v, d); else this.pad(e.ms, t, e.v, d);
          break;
        case 'bass':
          if (samp && this.sample(inst, e.m, t, e.v, d, { wet: 0.05 })) break;
          if (inst === 'analog') this.analog(e.m, t, e.v, d); else this.bass(e.m, t, e.v, d);
          break;
        case 'voice': {
          const vv = e.v * (e.part ? 0.85 : 1);
          if (samp && this.sample(inst, e.m, t, vv, d, { att: e.part ? 0.12 : 0.05, sustain: true })) break;
          this.voice(e.m, t, vv, d, e.choir); break;
        }
        case 'kick': this.kick(t, e.v, inst); break;
        case 'snare': this.snare(t, e.v, inst, e.brush); break;
        case 'hat': this.hat(t, e.v, inst); break;
        case 'click': this.click(t, e.acc); break;
      }
      this.curTrack = 'fx';
    },

    /* ---------- transport ---------- */
    play(r, opts) {
      this.ensure();
      if (this.playing) this.stop(true);
      this.r = r; this.opts = opts; this.loop = !!opts.loop; this.tempo = opts.tempo;
      this.idx = 0; this.iter = 0; this.uiQ = [];
      this.anchorTime = this.ctx.currentTime + 0.08; this.anchorBeat = 0;
      this.playing = true;
      this.timer = setInterval(() => this.tick(), 25);
      const raf = () => { if (!this.playing) return; this.drainUI(); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    },
    beatTime(b) { return this.anchorTime + (b - this.anchorBeat) * 60 / this.tempo; },
    nowBeat() { return this.anchorBeat + (this.ctx.currentTime - this.anchorTime) * this.tempo / 60; },
    setTempo(bpm) {
      if (!this.playing) { this.tempo = bpm; return; }
      const b = this.nowBeat(); this.anchorTime = this.ctx.currentTime; this.anchorBeat = b; this.tempo = bpm;
    },
    tick() {
      const horizon = this.ctx.currentTime + 0.14, ev = this.r.events, L = this.r.total;
      const spb = 60 / this.tempo;
      for (let guard = 0; guard < 400; guard++) {
        if (this.idx >= ev.length) {
          if (this.loop) {
            const endT = this.beatTime((this.iter + 1) * L);
            if (endT > horizon) break;
            this.iter++; this.idx = 0;
            if (this.opts.onLoop) this.uiQ.push({ t: endT, loop: this.iter });
            continue;
          }
          const endT = this.beatTime(L);
          if (!this.ending) { this.ending = true; this.uiQ.push({ t: endT + 0.3, end: true }); }
          break;
        }
        const e = ev[this.idx], b = e.t + this.iter * L, t = this.beatTime(b);
        if (t > horizon) break;
        this.idx++;
        if (t < this.ctx.currentTime - 0.05) continue;
        if (e.k === 'seg') { this.uiQ.push({ t, si: e.si, ci: e.ci }); continue; }
        this.fire(e, Math.max(t, this.ctx.currentTime), spb);
      }
    },
    drainUI() {
      const now = this.ctx.currentTime;
      while (this.uiQ.length && this.uiQ[0].t <= now) {
        const q = this.uiQ.shift();
        if (q.end) { const cb = this.opts.onEnd; this.stop(); if (cb) cb(); return; }
        if (q.loop !== undefined) { if (this.opts.onLoop) this.opts.onLoop(q.loop); continue; }
        if (this.opts.onSeg) this.opts.onSeg(q.si, q.ci);
      }
      this.uiQ.sort((a, b) => a.t - b.t);
    },
    stop(silent) {
      if (!this.playing) return;
      this.playing = false; this.ending = false; clearInterval(this.timer); this.timer = null;
      this.killBus();
      if (!silent && this.opts && this.opts.onStop) this.opts.onStop();
    },

    /* ---------- WAV bounce (faster than real time) ---------- */
    async renderWav(r, tempo, opts) {
      opts = opts || {};
      if (this.playing) this.stop();
      this.ensure();
      await this.preload(this.mix);
      const sr = 44100, spb = 60 / tempo, lenSec = r.total * spb + 3.5;
      const off = new (root.OfflineAudioContext || root.webkitOfflineAudioContext)(2, Math.ceil(lenSec * sr), sr);
      const keys = ['ctx', 'master', 'eq', 'verb', 'verbGain', 'noise', 'bus', 'busVerb', 'tracks', 'spaceName', 'verbCtx'];
      const saved = {}; keys.forEach(k => { saved[k] = this[k]; });
      // build and schedule the whole song synchronously on the offline graph, then restore the live engine
      // BEFORE awaiting the render, so other timers (groove engine, tuner) never see the offline context
      try {
        this.ctx = off; this.spaceName = null; this.buildGraph(off); this.newBus();
        for (const e of r.events) { if (e.k !== 'seg' && (opts.click || e.k !== 'click')) this.fire(e, 0.05 + e.t * spb, spb); }
      } finally { keys.forEach(k => { this[k] = saved[k]; }); this.curTrack = 'fx'; }
      const rendered = await off.startRendering();
      return encodeWav(rendered);
    },

    /* ---------- one-shots (always on the unity "fx" strip) ---------- */
    now() { this.ensure(); this.curTrack = 'fx'; return this.ctx.currentTime + 0.02; },
    tap(m) { this.keys(m, this.now(), 1, 1.2); },
    pluckNow(m, d) { this.string(m, this.now(), 1, d || 2); },
    strumNow(ms) { this.strum(ms, this.now(), 0.9, 'D', 2); },
    sing(ms, d, choir) { const t = this.now(); ms.forEach((m, i) => this.voice(m, t, i ? 0.7 : 0.9, d || 1.6, choir || ms.length > 2)); },
    playNotes(ms, gap, d) { const t = this.now(); ms.forEach((m, i) => this.keys(m, t + i * (gap || 0), 1, d || 1)); },
    /* audition one instrument (sample or synth) on the fx strip */
    async audition(inst, ms) {
      this.ensure(); if (this.isSample(inst) || (await this.loadManifest(), this.isSample(inst))) await this.loadBank(inst).catch(() => null);
      const t = this.now();
      if (['classic', '808', 'acoustic', 'brush', 'electro'].includes(inst)) { [0, 0.25, 0.5, 0.75].forEach((o, i) => { this.curTrack = 'fx'; this.kick(t + o * 2, 1, inst); this.hat(t + o * 2 + 0.25, 1, inst); if (i % 2) this.snare(t + o * 2, 1, inst); }); return; }
      ms.forEach((m, i) => {
        const tt = t + i * 0.03; this.curTrack = 'fx';
        if (this.isSample(inst) && this.sample(inst, m, tt, 0.9, 1.6)) return;
        if (inst === 'fmkeys') this.fmkeys(m, tt, 0.9, 1.4); else if (inst === 'supersaw') this.supersaw([m], tt, 1, 1.6); else if (inst === 'synthpad') this.pad([m], tt, 1, 1.6);
        else if (inst === 'analog') this.analog(m - 12, tt, 1, 0.8); else if (inst === 'synthbass') this.bass(m - 12, tt, 1, 0.8); else if (inst === 'voice') this.voice(m, tt, 0.8, 1.5, false);
        else if (inst === 'synthkeys') this.keys(m, tt, 1, 1.2); else this.string(m, tt, 1, 1.6);
      });
    },

    /* ---------- microphone: tuner + recorder ---------- */
    async mic() {
      if (this.stream && this.stream.active) return this.stream;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      return this.stream;
    },
    async startTuner(cb) {
      this.ensure();
      const stream = await this.mic();
      const c = this.ctx, src = c.createMediaStreamSource(stream), an = c.createAnalyser();
      an.fftSize = 4096; src.connect(an);
      const buf = new Float32Array(an.fftSize), half = new Float32Array(an.fftSize / 2);
      // pitchy (MIT, McLeod pitch method) gives a clarity score, so noise and breath are rejected; autocorrelation is the fallback
      const det = root.Pitchy ? root.Pitchy.PitchDetector.forFloat32Array(half.length) : null;
      if (det) det.minVolumeDecibels = -45;
      this.tunerOn = true; this.tunerSrc = src;
      let smooth = 0;
      const loop = () => {
        if (!this.tunerOn) return;
        an.getFloatTimeDomainData(buf);
        // decimate by 2: the window covers ~85 ms, enough periods for low bass (C1 = 32.7 Hz) at half the cost
        for (let i = 0; i < half.length; i++) half[i] = (buf[2 * i] + buf[2 * i + 1]) * 0.5;
        let f = -1;
        if (det) {
          const [p, clarity] = det.findPitch(half, c.sampleRate / 2);
          if (clarity > 0.88 && p > 27 && p < 1400) f = p;
          else { let ms = 0; for (let i = 0; i < half.length; i++) ms += half[i] * half[i]; if (10 * Math.log10(ms / half.length + 1e-12) > -30) f = autoCorrelate(half, c.sampleRate / 2); }
        } else f = autoCorrelate(half, c.sampleRate / 2);
        if (f > 0) { smooth = smooth && Math.abs(f - smooth) / smooth < 0.03 ? smooth * 0.7 + f * 0.3 : f; cb(smooth); } else cb(-1);
        setTimeout(loop, 60);
      };
      loop();
    },
    stopTuner() { this.tunerOn = false; try { this.tunerSrc && this.tunerSrc.disconnect(); } catch (e) {} this.releaseMic(); },
    async startRec() {
      const stream = await this.mic();
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const type = types.find(t => root.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      this.rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      this.chunks = []; this.recStart = Date.now();
      this.rec.ondataavailable = e => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.start(250);
    },
    stopRec() {
      return new Promise(res => {
        if (!this.rec) return res(null);
        const rec = this.rec; this.rec = null;
        rec.onstop = () => { const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' }); this.releaseMic(); res({ blob, dur: (Date.now() - this.recStart) / 1000 }); };
        rec.stop();
      });
    },
    releaseMic() { if (!this.tunerOn && !this.rec && !this.specOn && this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; } }
  };

  /* 16-bit PCM WAV encoder */
  function encodeWav(buf) {
    const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, bytes = 44 + n * ch * 2;
    const out = new DataView(new ArrayBuffer(bytes));
    const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); out.setUint32(4, bytes - 8, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
    out.setUint16(22, ch, true); out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
    w(36, 'data'); out.setUint32(40, n * ch * 2, true);
    const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
    return new Uint8Array(out.buffer);
  }

  /* autocorrelation pitch detector (ACF2+ style) — fallback when pitchy is unavailable */
  function autoCorrelate(buf, sr) {
    let size = buf.length, rms = 0;
    for (let i = 0; i < size; i++) rms += buf[i] * buf[i];
    if (Math.sqrt(rms / size) < 0.012) return -1;
    let r1 = 0, r2 = size - 1; const th = 0.2;
    for (let i = 0; i < size / 2; i++) if (Math.abs(buf[i]) < th) { r1 = i; break; }
    for (let i = 1; i < size / 2; i++) if (Math.abs(buf[size - i]) < th) { r2 = size - i; break; }
    const b = buf.slice(r1, r2); size = b.length;
    const c = new Float32Array(size);
    for (let i = 0; i < size; i++) { let s = 0; for (let j = 0; j < size - i; j++) s += b[j] * b[j + i]; c[i] = s; }
    let d = 0; while (d < size - 1 && c[d] > c[d + 1]) d++;
    let maxv = -1, maxp = -1;
    for (let i = d; i < size; i++) if (c[i] > maxv) { maxv = c[i]; maxp = i; }
    if (maxp <= 0) return -1;
    let T0 = maxp;
    const x1 = c[T0 - 1], x2 = c[T0], x3 = c[T0 + 1] || 0;
    const a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
    if (a) T0 = T0 - bb / (2 * a);
    const f = sr / T0;
    return f > 27 && f < 1400 ? f : -1;
  }
  A.autoCorrelate = autoCorrelate;
  A.encodeWav = encodeWav;
  root.VA = A;
})(typeof self !== 'undefined' ? self : this);
