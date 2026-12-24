/**
 * What Mr. D.O.M. can do without the AI (nothing is sent anywhere): play a song excerpt with its lines in time,
 * ask which song a line is from, and show a moving picture. Used by src/components/DomChat.astro.
 */
export type Song = { id: string; title: string; href: string; seconds: number; lines: [number, string][] };
export type Extras = { pages: Record<string, string>; songs: Song[]; say: Record<string, string> };
type Kit = { log: HTMLElement; say: (text: string) => Promise<unknown>; me: (text: string) => void; scroll: () => void };
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const shuffle = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const domFun = ({ songs, say: S }: Extras, kit: Kit) => {
  let audio: HTMLAudioElement | null = null, halt = () => {};
  const stop = () => { halt(); audio?.pause(); audio = null; };

  // ▶ one song: the button, the line being sung, and the way to the whole song
  const player = (s: Song, start = false) => {
    const box = el('div', `tune song-${s.id}`), b = el('button', 'tune-btn'), line = el('p', 'sung'), full = el('a', 'tune-full', S.whole);
    const icon = el('span', 'tune-i', '▶'), name = el('span', '', s.title), secs = el('span', 'ltr', `0:${String(Math.round(s.seconds)).padStart(2, '0')}`);
    b.type = 'button'; icon.setAttribute('aria-hidden', 'true'); name.translate = false; b.append(icon, name, secs);
    line.lang = 'en'; line.dir = 'ltr'; line.translate = false; line.setAttribute('aria-live', 'off'); line.hidden = true;
    full.href = s.href; box.append(b, line, full);
    b.addEventListener('click', () => {
      if (box.classList.contains('playing')) { stop(); return; }
      stop();
      document.querySelectorAll<HTMLElement>('.playing > .hear .hear-btn, .playing .hear-btn').forEach((x) => x.click()); // one song at a time
      document.querySelectorAll<HTMLMediaElement>('audio, video:not([muted])').forEach((m) => { if (!m.muted) m.pause(); });
      const a = new Audio(`/film/${s.id}.m4a`); audio = a;
      halt = () => { box.classList.remove('playing'); icon.textContent = '▶'; b.removeAttribute('aria-label'); line.hidden = true; halt = () => {}; };
      box.classList.add('playing'); icon.textContent = '■'; b.setAttribute('aria-label', `${S.stop}: ${s.title}`);
      a.addEventListener('timeupdate', () => { if (audio !== a) return; const now = [...s.lines].reverse().find((l) => l[0] <= a.currentTime + 0.1); if (now && line.textContent !== now[1]) { line.textContent = now[1]; line.hidden = false; kit.scroll(); } box.style.setProperty('--at', String(a.currentTime / s.seconds)); });
      const end = () => { if (audio === a) stop(); };
      a.addEventListener('ended', end); a.addEventListener('error', end); a.play().catch(end);
    });
    kit.log.append(box); kit.scroll();
    if (start) b.click();
  };

  // A reply that names a song gets that song's button
  const mention = (text: string) => { const low = text.toLowerCase(), s = songs.find((x) => low.includes(`/${x.id}/`) || low.includes(x.title.toLowerCase())); if (s) player(s); };

  let last = '';
  const play = () => { const s = shuffle(songs.filter((x) => x.id !== last))[0]; if (!s) return; last = s.id; kit.me(S.play); kit.say(S.heard); player(s, true); };

  // Quiz: one line of each song, never a line that gives the title away
  const quiz = async () => {
    stop(); kit.me(S.quiz);
    const rounds = shuffle(songs); let n = 0, good = 0;
    const round = async () => {
      const s = rounds[n++], tell = s.title.slice(0, 5).toLowerCase();
      const line = shuffle(s.lines.map((l) => l[1].replace(/[,.]$/, '')).filter((x) => x.split(' ').length > 2 && !x.toLowerCase().includes(tell)))[0];
      await kit.say(S.ask);
      const q = el('p', 'quote', line); q.lang = 'en'; q.dir = 'ltr'; q.translate = false;
      const opts = el('div', 'opts'); opts.setAttribute('role', 'group'); opts.setAttribute('aria-label', S.ask);
      for (const o of songs) {
        const b = el('button', 'opt', o.title); b.type = 'button'; b.translate = false;
        b.addEventListener('click', async () => {
          opts.querySelectorAll('button').forEach((x) => { x.disabled = true; if (x.textContent === s.title) x.classList.add('yes'); });
          const hit = o === s; if (hit) good++; else b.classList.add('no');
          await kit.say(hit ? S.right : S.wrong.replace('{title}', s.title));
          player(s);
          if (n < rounds.length) { const nx = el('button', 'chip', `${S.next} (${n + 1}/${rounds.length})`); nx.type = 'button'; nx.addEventListener('click', () => { nx.remove(); stop(); round(); }); kit.log.append(nx); kit.scroll(); }
          else { if (good === rounds.length) gif(); kit.say((good === rounds.length ? S.all : S.some).replace('{n}', String(good)).replace('{m}', String(rounds.length))); }
        });
        opts.append(b);
      }
      kit.log.append(q, opts); kit.scroll();
    };
    if (rounds.length) await round();
  };

  // A moving picture made from the band's own art; a still one for people who asked for less motion
  const GIFS = ['dom-headbang', 'dip-scream', 'rush-nod']; let g = Math.floor(Math.random() * GIFS.length);
  const gif = () => { const i = el('img', 'gif'); i.width = 480; i.height = 480; i.alt = ''; i.src = `/news/gifs/${GIFS[g++ % GIFS.length]}${calm() ? '-still.webp' : '.gif'}`; i.addEventListener('load', kit.scroll); kit.log.append(i); };
  const smile = () => { kit.me(S.gif); gif(); kit.say(S.smile); };
  return { mention, play, quiz, smile, stop };
};
