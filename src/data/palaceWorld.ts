/**
 * The Palace (/palace/): the band's own point-and-click hidden-object game, as data.
 * Zones, hotspots, the Killer Maze graph, clues, puzzles, tracks and rewards live here; the page
 * (src/components/Palace.astro) renders them and the client (src/scripts/palace/*.ts) plays them.
 *
 * Truth rules: trivia numbers come from src/content (see `deriveFacts`), lyric lines only from
 * content-lyrics/hooks.json, tracks and rewards only from files that already exist on the site.
 * Every visible word is an i18n key under `palace.*` in src/content/i18n/*.json.
 *
 * Art override slots: drop `public/scenes/<zone>/bg.webp` (and/or `fg.webp`) to replace the procedural
 * SVG background/foreground of a zone; the page only links files that exist at build time.
 */

export type ZoneId = 'gate' | 'yard' | 'maze' | 'backstage' | 'booth' | 'sanctum';

export interface Zone {
  id: ZoneId;
  /** i18n key of the zone name (breadcrumb, map, heading) */
  name: string;
  /** i18n key of the screen-reader description of the scene */
  desc: string;
  /** i18n key of the hint for this zone */
  hint: string;
  /** zone the breadcrumb goes back through */
  parent: ZoneId | null;
}

export const zones: Zone[] = [
  { id: 'gate', name: 'palace.zGate', desc: 'palace.dGate', hint: 'palace.hintYard', parent: null },
  { id: 'yard', name: 'palace.zYard', desc: 'palace.dYard', hint: 'palace.hintYard', parent: 'gate' },
  { id: 'maze', name: 'palace.zMaze', desc: 'palace.dMaze', hint: 'palace.hintMaze', parent: 'yard' },
  { id: 'backstage', name: 'palace.zBack', desc: 'palace.dBack', hint: 'palace.hintBack', parent: 'maze' },
  { id: 'booth', name: 'palace.zBooth', desc: 'palace.dBooth', hint: 'palace.hintDone', parent: 'backstage' },
  { id: 'sanctum', name: 'palace.zSanctum', desc: 'palace.dSanctum', hint: 'palace.hintDone', parent: 'backstage' },
];

export interface Hotspot {
  id: string;
  zone: ZoneId;
  /** i18n key of the accessible name */
  label: string;
  /** icon shown on the button (decorative) */
  icon: string;
  /** position inside the scene, in % of its width/height (centre of the button) */
  x: number;
  y: number;
}

export const hotspots: Hotspot[] = [
  { id: 'padlock', zone: 'yard', label: 'palace.hPadlock', icon: '🔒', x: 76, y: 56 },
  { id: 'amp', zone: 'yard', label: 'palace.hAmp', icon: '🔊', x: 22, y: 72 },
  { id: 'sigil', zone: 'yard', label: 'palace.hSigil', icon: '✍️', x: 46, y: 44 },
  { id: 'flyer', zone: 'yard', label: 'palace.hFlyer', icon: '📜', x: 18, y: 36 },
  { id: 'door', zone: 'yard', label: 'palace.hDoor', icon: '🚪', x: 76, y: 78 },
  { id: 'curtains', zone: 'backstage', label: 'palace.hCurtains', icon: '🎭', x: 50, y: 22 },
  { id: 'console', zone: 'backstage', label: 'palace.hConsole', icon: '🎚️', x: 50, y: 62 },
  { id: 'amps', zone: 'backstage', label: 'palace.hAmps', icon: '📦', x: 16, y: 58 },
  { id: 'notebook', zone: 'backstage', label: 'palace.hNotebook', icon: '📓', x: 32, y: 82 },
  { id: 'ledger', zone: 'backstage', label: 'palace.hLedger', icon: '📒', x: 68, y: 82 },
  { id: 'boothDoor', zone: 'backstage', label: 'palace.hBoothDoor', icon: '🎛️', x: 84, y: 40 },
  { id: 'sanctumDoor', zone: 'backstage', label: 'palace.hSanctumDoor', icon: '🕯️', x: 16, y: 37 },
];

/* ---------------- Killer Maze: a node graph on a 5 x 4 grid ---------------- */
export type ClueId = 'c1' | 'c2' | 'c3' | 'c4';
export interface MazeNode {
  id: string;
  /** grid column (0..4) and row (0..3); north = row - 1 */
  c: number;
  r: number;
  /** what waits in this alcove, if anything */
  clue?: ClueId;
  relic?: boolean;
  /** plays the Killer Maze hook clip in the audio deck */
  hook?: boolean;
}

export const maze = {
  cols: 5,
  rows: 4,
  start: 'A',
  door: 'P',
  /** clues needed before the Stage Door opens */
  cluesNeeded: 2,
  /** idle seconds (or dead ends) before the hint pulse shows the way */
  hintAfterSeconds: 20,
  hintAfterDeadEnds: 3,
  nodes: [
    { id: 'A', c: 0, r: 3 },
    { id: 'B', c: 1, r: 3 },
    { id: 'C', c: 1, r: 2 },
    { id: 'D', c: 0, r: 2, clue: 'c1' },
    { id: 'E', c: 1, r: 1 },
    { id: 'F', c: 0, r: 1, relic: true },
    { id: 'G', c: 0, r: 0, hook: true },
    { id: 'H', c: 2, r: 1 },
    { id: 'I', c: 2, r: 0, clue: 'c2' },
    { id: 'R', c: 3, r: 0, clue: 'c4' },
    { id: 'J', c: 3, r: 1 },
    { id: 'K', c: 3, r: 2 },
    { id: 'L', c: 2, r: 2, relic: true },
    { id: 'M', c: 3, r: 3, clue: 'c3' },
    { id: 'Q', c: 2, r: 3, relic: true },
    { id: 'N', c: 4, r: 2 },
    { id: 'O', c: 4, r: 1 },
    { id: 'P', c: 4, r: 0 },
  ] as MazeNode[],
  edges: [
    ['A', 'B'], ['B', 'C'], ['B', 'Q'], ['C', 'D'], ['C', 'E'], ['E', 'F'], ['F', 'G'], ['E', 'H'], ['H', 'I'], ['I', 'R'],
    ['H', 'J'], ['J', 'K'], ['K', 'L'], ['K', 'M'], ['K', 'N'], ['N', 'O'], ['O', 'P'],
  ] as Array<[string, string]>,
};

/** Clue texts are i18n keys; {placeholders} are filled from `deriveFacts`. */
export const clues: Record<ClueId, string> = { c1: 'palace.c1', c2: 'palace.c2', c3: 'palace.c3', c4: 'palace.c4' };
export const relicsNeeded = maze.nodes.filter((n) => n.relic).length;

/* ---------------- Tracks: only audio that already exists on the site ---------------- */
export interface Track { id: string; src: string; title: string; /** i18n key, or null when the title is a song name */ titleKey: string | null; seconds: number; release: string | null }
export const tracks: Track[] = [
  { id: 'killer-maze', src: '/reels/song-killer-maze.mp4', title: 'Killer Maze', titleKey: null, seconds: 14, release: 'killer-maze' },
  { id: 'cornucopium', src: '/reels/song-cornucopium.mp4', title: 'cornucopium', titleKey: null, seconds: 14, release: 'cornucopium' },
  { id: 'gray-gatz-be', src: '/reels/song-gray-gats-be.mp4', title: 'Gray Gatz Be', titleKey: null, seconds: 14, release: 'gray-gatz-be' },
  { id: 'insurrexion-mania', src: '/reels/song-insurrexion-mania.mp4', title: 'InsurREXion (MANIA)', titleKey: null, seconds: 14, release: 'insurrexion-mania' },
  { id: 'mix', src: '/reels/song-mix.mp4', title: '', titleKey: 'palace.trMix', seconds: 18, release: null },
];

/* ---------------- Intriguing extras ---------------- */
/** The yard's signal lamp blinks the gate code (digit d = d short blinks, 0 = one long one), for those who watch. */
export const signal = { x: 91, y: 12, on: 230, off: 270, gap: 1100, rest: 2400 };
export const signalPattern = (code: string): Array<[boolean, number]> => {
  const out: Array<[boolean, number]> = [];
  [...code].forEach((ch, i) => {
    const d = Number(ch);
    if (d === 0) out.push([true, signal.on * 4], [false, signal.off]);
    for (let k = 0; k < d; k++) out.push([true, signal.on], [false, signal.off]);
    out.push([false, i === code.length - 1 ? signal.rest : signal.gap]);
  });
  return out;
};
export interface DailyNote { kind: 'line' | 'fact'; text: string; song?: string }
/** Today's note in the maze: same for everyone on a given local day, changes at midnight. */
export const noteOfDay = (notes: DailyNote[], now: Date): DailyNote | null => {
  if (!notes.length) return null;
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return notes[day % notes.length];
};

/* ---------------- Puzzles ---------------- */
/** Sanctum cipher: finish a notebook line, then name its song. Lines come from content-lyrics/hooks.json. */
export const cipher = { song: 'killer-maze', lineStart: 'Cutting winds', answer: 'approaching', decoys: ['nothing', 'bewitching', 'claustrophobia'] };

/** Songs whose hook lines fill the lyric notebook (keys of content-lyrics/hooks.json). */
export const notebookSongs = ['killer-maze', 'cornucopium', 'gray-gatz-be', 'insurrexion-mania'];

/* ---------------- Facts from src/content (never typed in by hand) ---------------- */
export interface Facts {
  names: string[];
  singles: number;
  releaseDate: string;
  releaseMonth: number;
  founded: number;
  country: string;
  gateCode: string;
}
const lastDigit = (n: number) => String(Math.abs(Math.trunc(n))).slice(-1);
export const deriveFacts = (input: { names: string[]; releaseDates: string[]; founded: number; country: string }): Facts => {
  const dates = [...input.releaseDates].sort();
  const first = dates[0] ?? '';
  const month = Number(first.slice(5, 7)) || 0;
  // gate code = members on the amp, singles on the flyer, release month in chalk (one digit each, in that order)
  return {
    names: input.names,
    singles: dates.length,
    releaseDate: first,
    releaseMonth: month,
    founded: input.founded,
    country: input.country,
    gateCode: lastDigit(input.names.length) + lastDigit(dates.length) + lastDigit(month),
  };
};

/* ---------------- State ---------------- */
export const storageKey = 'bd316palace';
export const introKey = 'bd316palace-intro';
export interface PalaceState {
  v: 1;
  zone: ZoneId;
  /** zones the player may travel to */
  open: ZoneId[];
  found: string[];
  clues: ClueId[];
  relics: string[];
  items: string[];
  solved: string[];
  visited: string[];
  node: string;
  deadEnds: number;
  fx: boolean;
  text: boolean;
  /** room tone on/off (the 🌧️ button) */
  ambience: boolean;
  /** volumes 0..1: sound effects and room tone; muted silences both and is remembered */
  sound: number;
  tone: number;
  muted: boolean;
  /** sessions that opened the Palace (the gate notices when you come back) */
  visits: number;
  /** light vibration on phones when something is found (also needs effects on) */
  vibrate: boolean;
  /** text size: 0 normal, 1 large, 2 larger */
  size: number;
}
export const freshState = (fx = true): PalaceState => ({
  v: 1, zone: 'yard', open: ['gate', 'yard'], found: [], clues: [], relics: [], items: [], solved: [], visited: [maze.start], node: maze.start,
  deadEnds: 0, fx, text: false, ambience: true, sound: 0.7, tone: 0.6, muted: false, visits: 0, vibrate: true, size: 0,
});
/** Quiet answers for taps on empty space, so nothing feels broken (i18n keys). */
export const emptyLines = ['palace.empty1', 'palace.empty2', 'palace.empty3', 'palace.empty4'];
/** Lines for a returning visitor, picked by visit count (i18n keys). */
export const returnLines = ['palace.return1', 'palace.return2', 'palace.return3'];
/** The lamp colour follows the visitor's local hour. */
export type Hour = 'dawn' | 'day' | 'dusk' | 'night';
export const hourOf = (h: number): Hour => (h >= 5 && h < 8 ? 'dawn' : h >= 8 && h < 17 ? 'day' : h >= 17 && h < 21 ? 'dusk' : 'night');

/* ---------------- Progress: what counts as "found" in each zone ---------------- */
/** Zones with things to find (the booth and the sanctum are rewards, not searches). */
export const searchZones: ZoneId[] = ['yard', 'maze', 'backstage'];
const clueAt = new Map(maze.nodes.filter((n) => n.clue).map((n) => [n.id, n.clue as ClueId]));
export const zoneTargets = (zone: ZoneId): string[] => (zone === 'maze'
  ? maze.nodes.filter((n) => n.clue || n.relic).map((n) => n.id)
  : hotspots.filter((h) => h.zone === zone).map((h) => h.id));
type Progress = Pick<PalaceState, 'found' | 'clues' | 'relics'>;
export const zoneProgress = (s: Progress, zone: ZoneId): { n: number; total: number } => {
  const targets = zoneTargets(zone);
  const has = (id: string) => (zone === 'maze' ? s.relics.includes(id) || s.clues.includes(clueAt.get(id) as ClueId) : s.found.includes(id));
  return { n: targets.filter(has).length, total: targets.length };
};
export const totalProgress = (s: Progress): number => {
  let n = 0, total = 0;
  for (const z of searchZones) { const p = zoneProgress(s, z); n += p.n; total += p.total; }
  return total ? Math.round((n / total) * 100) : 0;
};

/* ---------------- Front door: the home page sends a session's first visit to the Palace ---------------- */
/** localStorage: 'site' = always open the website, 'palace' = start in the Palace (the default) */
export const entryKey = 'bd316entry';
/** sessionStorage: set on the first home or Palace page of a session; after that nobody is sent anywhere */
export const doorKey = 'bd316door';
/** User agents of search engines, link previews and test robots: they always get the home page itself. */
export const botAgents = 'bot|crawl|spider|slurp|mediapartners|preview|lighthouse|pagespeed|inspectiontool|headless|facebookexternalhit|embedly|whatsapp|telegram|discord|validator|curl|wget|python|httpclient|puppeteer|playwright';
/**
 * The tiny inline script placed early in the <head> of every home page (the same text everywhere, so postbuild adds a
 * single CSP hash). It redirects with location.replace before the hero paints, and never for: deep links (any path
 * other than "/" or "/<lang>/", or a #hash), ?home, ?source=app or the installed app, robots (navigator.webdriver, bot
 * agents), the second page of a session (session flag), navigation inside the site (same-origin referrer), visitors
 * who chose "straight to the website", and browsers that block storage (the visit could not be remembered).
 */
export const frontDoorScript = (langs: readonly string[]): string => [
  '(function(){var w=window,l=location,n=navigator,r=document.referrer,f;',
  `var m=l.pathname.match(/^\\/(?:(${langs.join('|')})\\/)?$/);`,
  `try{f=w.sessionStorage.getItem('${doorKey}');w.sessionStorage.setItem('${doorKey}','1')}catch(e){f='blocked'}`,
  `if(f||!m||l.hash||/[?&](home|source=app)([=&]|$)/.test(l.search)||n.webdriver||/${botAgents}/i.test(n.userAgent)||n.standalone||(self.matchMedia&&matchMedia('(display-mode: standalone),(display-mode: fullscreen),(display-mode: minimal-ui),(display-mode: window-controls-overlay)').matches))return;`,
  `try{if(w.localStorage.getItem('${entryKey}')==='site')return;if(r&&new URL(r).origin===l.origin)return}catch(e){return}`,
  "l.replace('/palace/'+(m[1]&&m[1]!=='en'?m[1]+'/':''))})();",
].join('');
