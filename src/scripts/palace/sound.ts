// The Palace sound: everything is synthesized with Web Audio (no audio files). Two buses with their own volume:
// room tone (a quiet bed per zone: sodium-lamp buzz + distant rain in the yard, moving air in the maze, a mains hum
// backstage, a soft held chord in the sanctum) and sound effects (tap click, find chime, completion stamp).
// Nothing is created before a user gesture: call unlock() from a tap or key press.
import type { ZoneId } from '../../data/palaceWorld';

export interface SoundLevels { sound: number; tone: number; muted: boolean; toneOn: boolean }

type Stop = () => void;

export const createSound = (initial: SoundLevels) => {
  let ctx: AudioContext | null = null;
  let toneBus: GainNode | null = null;
  let sfxBus: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let levels = { ...initial };
  let ducked = false;
  let zone: ZoneId | null = null;
  let stopZone: Stop | null = null;

  const toneLevel = () => (levels.muted || !levels.toneOn ? 0 : levels.tone * 0.14 * (ducked ? 0.25 : 1));
  const sfxLevel = () => (levels.muted ? 0 : levels.sound * 0.6);
  const ramp = (g: AudioParam, v: number, t = 0.35) => { if (ctx) g.setTargetAtTime(v, ctx.currentTime, t); };

  const build = (): boolean => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    toneBus = ctx.createGain(); toneBus.gain.value = 0; toneBus.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxLevel(); sfxBus.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    // brown-ish noise: soft like rain on a far roof, not a hiss
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.5; }
    return true;
  };

  /* ---------- room tone graphs (each returns a function that fades it out and stops it) ---------- */
  const noiseSource = () => { const s = ctx!.createBufferSource(); s.buffer = noise; s.loop = true; return s; };
  const osc = (type: OscillatorType, freq: number) => { const o = ctx!.createOscillator(); o.type = type; o.frequency.value = freq; return o; };
  const gain = (v: number) => { const g = ctx!.createGain(); g.gain.value = v; return g; };
  const filter = (type: BiquadFilterType, freq: number, q = 0.7) => { const f = ctx!.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  const graph = (id: ZoneId): Stop => {
    const out = gain(0);
    out.connect(toneBus!);
    const sources: AudioScheduledSourceNode[] = [];
    const add = <T extends AudioScheduledSourceNode>(s: T) => { sources.push(s); return s; };
    if (id === 'yard' || id === 'gate') {
      // distant rain
      add(noiseSource()).connect(filter('lowpass', 1300)).connect(gain(0.7)).connect(out);
      // sodium lamp: a thin 100 Hz buzz that wavers like a tired ballast
      const buzz = gain(0.05);
      add(osc('sawtooth', 100)).connect(filter('bandpass', 200, 6)).connect(buzz).connect(out);
      const wobble = gain(0.025); add(osc('sine', 0.23)).connect(wobble).connect(buzz.gain);
    } else if (id === 'maze') {
      // moving air: noise through a slowly sweeping band
      const band = filter('bandpass', 420, 0.9);
      add(noiseSource()).connect(band).connect(gain(0.9)).connect(out);
      const sweep = gain(260); add(osc('sine', 0.06)).connect(sweep).connect(band.frequency);
      add(osc('sine', 41)).connect(gain(0.12)).connect(out);
    } else if (id === 'sanctum') {
      // a soft held fifth that breathes
      const pad = gain(0.06);
      add(osc('sine', 220)).connect(pad); add(osc('sine', 330)).connect(pad); add(osc('triangle', 110)).connect(gain(0.5)).connect(pad);
      pad.connect(out);
      const breathe = gain(0.025); add(osc('sine', 0.12)).connect(breathe).connect(pad.gain);
      add(noiseSource()).connect(filter('lowpass', 500)).connect(gain(0.15)).connect(out);
    } else {
      // backstage and booth: mains hum and a faint amp hiss
      add(osc('sine', 50)).connect(gain(0.3)).connect(out);
      add(osc('sine', 100)).connect(gain(0.12)).connect(out);
      add(noiseSource()).connect(filter('highpass', 3200)).connect(gain(id === 'booth' ? 0.08 : 0.05)).connect(out);
    }
    for (const s of sources) s.start();
    ramp(out.gain, 1, 0.8);
    return () => {
      ramp(out.gain, 0, 0.4);
      const end = ctx!.currentTime + 2;
      for (const s of sources) s.stop(end);
    };
  };

  const applyZone = () => {
    if (!ctx || !zone) return;
    stopZone?.();
    stopZone = graph(zone);
  };

  /* ---------- sound effects ---------- */
  const blip = (freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
    const o = osc(type, freq), g = gain(0);
    o.connect(g).connect(sfxBus!);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.start(at); o.stop(at + dur + 0.05);
  };
  const ready = () => !!ctx && sfxLevel() > 0;

  return {
    /** Create the audio graph; only call from a user gesture (tap, click, key). */
    unlock() {
      if (!ctx && !build()) return;
      void ctx!.resume();
      ramp(toneBus!.gain, toneLevel());
      if (!stopZone) applyZone();
    },
    setZone(id: ZoneId) { if (id === zone) return; zone = id; applyZone(); },
    setLevels(next: SoundLevels) {
      levels = { ...next };
      if (!ctx) return;
      ramp(toneBus!.gain, toneLevel(), 0.2);
      ramp(sfxBus!.gain, sfxLevel(), 0.05);
    },
    /** quieter room tone while a track plays in the deck */
    duck(on: boolean) { ducked = on; if (ctx) ramp(toneBus!.gain, toneLevel(), 0.3); },
    click() { if (!ready()) return; const t = ctx!.currentTime; blip(1400, t, 0.05, 0.25, 'triangle'); blip(700, t, 0.07, 0.15); },
    chime() { if (!ready()) return; const t = ctx!.currentTime; blip(880, t, 1.1, 0.22); blip(1320, t + 0.07, 1.2, 0.16); blip(1760, t + 0.14, 1.3, 0.08); },
    stamp() { if (!ready()) return; const t = ctx!.currentTime; blip(110, t, 0.35, 0.5); blip(55, t, 0.5, 0.4); blip(660, t + 0.12, 0.9, 0.12); },
    /** pause all sound while the page is hidden (background tab, locked phone) */
    suspend() { if (ctx && ctx.state === 'running') void ctx.suspend(); },
    /** resume after the page is shown again, or after the browser interrupted audio (call, Bluetooth switch) */
    resume() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume(); },
    started: () => !!ctx,
  };
};
