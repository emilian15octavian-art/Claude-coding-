// The Palace audio: a persistent deck (one <audio> element that survives every zone change) playing only clips that
// already exist on the site, plus a quiet synthesized rain + industrial hum that starts only after a user gesture.

export interface DeckTrack { id: string; src: string; name: string; seconds: number }

export const createDeck = (root: HTMLElement, list: DeckTrack[], S: Record<string, string>, onChange: (id: string | null) => void) => {
  const audio = root.querySelector<HTMLAudioElement>('[data-audio]')!;
  const title = root.querySelector<HTMLElement>('[data-deck-title]')!;
  const icon = root.querySelector<HTMLElement>('[data-deck-icon]')!;
  const label = root.querySelector<HTMLElement>('[data-deck-label]')!;
  let index = -1;
  const sync = () => {
    const playing = !audio.paused && !audio.ended;
    icon.textContent = playing ? '⏸' : '▶';
    label.textContent = playing ? S.deckPause : S.deckPlay;
    title.textContent = index >= 0 ? list[index].name : S.deckNone;
    onChange(playing && index >= 0 ? list[index].id : null);
  };
  const load = (i: number) => {
    index = (i + list.length) % list.length;
    audio.src = list[index].src;
  };
  const play = (id?: string): Promise<boolean> => {
    if (id) { const i = list.findIndex((t) => t.id === id); if (i >= 0 && i !== index) load(i); }
    if (index < 0) load(0);
    return audio.play().then(() => true, () => { sync(); return false; });
  };
  root.querySelector('[data-deck-play]')!.addEventListener('click', () => { if (audio.paused) void play(); else audio.pause(); });
  root.querySelector('[data-deck-next]')!.addEventListener('click', () => { load(index + 1); void play(); });
  for (const ev of ['play', 'pause', 'ended', 'emptied']) audio.addEventListener(ev, sync);
  sync();
  return { play, audio, current: () => (index >= 0 ? list[index].id : null) };
};

/** Rain (filtered noise) + a low hum, very quiet. Web Audio needs a gesture first; call start() from one. */
export const createAmbience = () => {
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let active = false, ducked = false;
  const level = () => (ducked ? 0.012 : 0.05);
  const build = () => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.5; }
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    noise.connect(lp).connect(gain);
    const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 55;
    const humGain = ctx.createGain(); humGain.gain.value = 0.25;
    hum.connect(humGain).connect(gain);
    noise.start(); hum.start();
    return true;
  };
  return {
    start() {
      if (!ctx && !build()) return;
      active = true;
      void ctx!.resume();
      gain!.gain.setTargetAtTime(level(), ctx!.currentTime, 0.4);
    },
    stop() { active = false; if (ctx && gain) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2); },
    /** quieter while a track plays in the deck */
    duck(on: boolean) { ducked = on; if (active && ctx && gain) gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.3); },
  };
};
