/* =====================================================================
   Sampled instruments (FluidR3 GM, CC BY 3.0, from www/sounds/).
   Banks load lazily in the background after the first tap; until a bank is
   ready every voice falls back to the built-in synth, so nothing ever waits.
   ===================================================================== */
const Sampler = { manifest: null, manifestP: null, banks: {}, loading: {}, failed: false };
const GUITAR_TONES = { steel: 'Acoustic steel', clean: 'Clean electric', synth: 'Synth pluck' };

function loadManifest() {
  if (Sampler.manifestP) return Sampler.manifestP;
  Sampler.manifestP = fetch('sounds/manifest.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
    .then((m) => (Sampler.manifest = m))
    .catch(() => { Sampler.failed = true; return null; });
  return Sampler.manifestP;
}
// Loads one instrument; resolves when every note is decoded. Notes become usable one by one as they arrive.
function loadInstrument(name) {
  if (Sampler.loading[name]) return Sampler.loading[name];
  Sampler.loading[name] = loadManifest().then(async (m) => {
    if (!m || !m.instruments[name] || !audio()) return false;
    const bank = (Sampler.banks[name] = { notes: [], buffers: new Map(), ready: false });
    const notes = m.instruments[name].notes;
    // Decode a few at a time so a low-end phone never gets a burst of work.
    for (let i = 0; i < notes.length; i += 4) {
      await Promise.all(notes.slice(i, i + 4).map(async (n) => {
        try {
          const r = await fetch('sounds/' + name + '/' + n + '.mp3');
          if (!r.ok) return;
          const buf = await ctx.decodeAudioData(await r.arrayBuffer());
          bank.buffers.set(n, buf);
        } catch (e) { ignoreErr(e, 'missing note: neighbours cover it'); }
      }));
      bank.notes = [...bank.buffers.keys()].sort((a, b) => a - b);
    }
    bank.ready = bank.notes.length > 0;
    if (bank.ready) updateSoundBadge();
    return bank.ready;
  });
  return Sampler.loading[name];
}
function sampleReady(name) { const b = Sampler.banks[name]; return !!(b && b.notes.length); }
function nearestSample(bank, midi) {
  let best = bank.notes[0];
  for (const n of bank.notes) if (Math.abs(n - midi) < Math.abs(best - midi)) best = n;
  return best;
}
// Starts a sampled voice. Returns a voice object compatible with startVoice(), or null when the bank is not ready.
function sampleVoice(name, midi, t, vel, opts) {
  const bank = Sampler.banks[name];
  if (!bank || !bank.notes.length) return null;
  opts = opts || {};
  const n = nearestSample(bank, midi), buf = bank.buffers.get(n);
  const src = ctx.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = Math.pow(2, (midi - n) / 12) * (S.a4 / 440);
  const out = ctx.createGain(), peak = Math.max(0.0002, (vel === undefined ? 0.6 : vel) * (opts.gain || 0.9));
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.004));
  let node = src;
  if (opts.lowpass) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = opts.lowpass; src.connect(lp); node = lp; }
  node.connect(out); out.connect(master);
  src.start(t);
  const rel = opts.release || 0.25;
  const v = {
    midi, ended: false,
    release(at) {
      if (v.ended) return; v.ended = true;
      at = Math.max(at === undefined ? ctx.currentTime : at, ctx.currentTime);
      const gp = out.gain;
      if (gp.cancelAndHoldAtTime) gp.cancelAndHoldAtTime(at); else { gp.cancelScheduledValues(at); gp.setValueAtTime(gp.value, at); }
      gp.setTargetAtTime(0.0001, at, rel / 4);
      try { src.stop(at + rel + 0.1); } catch (e) { ignoreErr(e); }
      src.onended = () => { const i = activeVoices.indexOf(v); if (i >= 0) activeVoices.splice(i, 1); try { out.disconnect(); } catch (e) { ignoreErr(e); } };
    }
  };
  activeVoices.push(v);
  if (activeVoices.length > 48) activeVoices[0].release();
  return v;
}
// Which sample bank (if any) serves a keyboard timbre or a pluck kind.
function bankForTimbre(timbre) { return { piano: 'piano', epiano: 'epiano', pad: 'pad' }[timbre] || null; }
function bankForPluck(kind) { return kind === 'bass' ? 'bass' : (S.guitarTone === 'synth' ? null : (S.guitarTone || 'steel')); }
function preloadSounds() {
  if (Sampler.preloaded) return; Sampler.preloaded = true;
  const go = () => {
    const want = [bankForTimbre(S.timbre) || 'piano', 'bass', bankForPluck('guitar')].filter(Boolean);
    want.reduce((p, n) => p.then(() => loadInstrument(n)), Promise.resolve());
  };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 600);
}
function updateSoundBadge() {
  const b = document.getElementById('soundBadge'); if (!b) return;
  const n = Object.keys(Sampler.banks).filter(sampleReady).length;
  b.textContent = Sampler.failed ? t('soundSynth') : n ? t('soundReal') : t('soundLoading');
}
