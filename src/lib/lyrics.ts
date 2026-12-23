/**
 * Song lyrics for the song pages and the "find a song by a line" box.
 * One source: the band's own sheets in content-lyrics/<song>.txt (never typed anywhere else).
 * Sheet marks: "# CHORUS", "# VERSE", "# BRIDGE" label the next part, "# CHORUS (repeat)" repeats the chorus,
 * "# (x2)" means the next part is sung twice, an empty line starts a new part. Every other "#" line is a note.
 */
const sheets = import.meta.glob<string>('../../content-lyrics/*.txt', { query: '?raw', import: 'default', eager: true });

export interface Part { id: string; kind?: 'chorus' | 'verse' | 'bridge'; times?: number; repeat: boolean; lines: string[] }

export const parseLyrics = (sheet: string): Part[] => {
  const parts: Part[] = [];
  let kind: Part['kind'], times: number | undefined, lines: string[] = [];
  const add = (p: Omit<Part, 'id'>) => parts.push({ id: `part-${parts.length + 1}`, ...p });
  const flush = () => {
    if (!lines.length) return;
    const same = parts.some((p) => p.lines.join('\n') === lines.join('\n'));
    add({ kind, times, repeat: same, lines });
    kind = undefined; times = undefined; lines = [];
  };
  for (const raw of sheet.split(/\r?\n/)) {
    const line = raw.trim();
    const mark = /^#\s*(chorus|verse|bridge)(\s*\(repeat\))?$/i.exec(line), x = /^#\s*\(x(\d)\)$/i.exec(line);
    if (mark) {
      flush();
      const k = mark[1].toLowerCase() as Part['kind'];
      if (mark[2]) { const first = parts.find((p) => p.kind === k); if (first) add({ kind: k, repeat: true, lines: first.lines }); } else kind = k;
    } else if (x) { flush(); times = +x[1]; } else if (!line) flush();
    else if (!line.startsWith('#')) lines.push(line);
  }
  flush();
  return parts;
};

export const getLyrics = (song: string): Part[] => {
  const sheet = sheets[`../../content-lyrics/${song}.txt`];
  return sheet ? parseLyrics(sheet) : [];
};
export const lyricsText = (parts: Part[]) => parts.map((p) => p.lines.join('\n')).join('\n\n');
