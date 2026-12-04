// The Palace audio deck: one <audio> element that survives every zone change and plays only clips that already exist
// on the site. The synthesized room tone and sound effects live in sound.ts.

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
