// The Palace: progress store. localStorage keeps progress across visits, sessionStorage remembers the intro.
// Storage can be blocked (private mode, strict settings): the game then keeps its state in memory only.
import { doorKey, entryKey, freshState, introKey, storageKey, zones, type PalaceState, type ZoneId } from '../../data/palaceWorld';

const zoneIds = new Set(zones.map((z) => z.id));
const read = (store: Storage | undefined, key: string): string | null => {
  try { return store ? store.getItem(key) : null; } catch { return null; }
};
const write = (store: Storage | undefined, key: string, value: string | null): boolean => {
  try {
    if (!store) return false;
    if (value === null) store.removeItem(key); else store.setItem(key, value);
    return true;
  } catch { return false; }
};
const local = (): Storage | undefined => { try { return window.localStorage; } catch { return undefined; } };
const session = (): Storage | undefined => { try { return window.sessionStorage; } catch { return undefined; } };
const unit = (v: unknown, d: number): number => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Load saved progress, keeping only well-formed fields (an edited or old save never breaks the game). */
export const load = (fxDefault: boolean): PalaceState => {
  const base = freshState(fxDefault);
  const raw = read(local(), storageKey);
  if (!raw) return base;
  let saved: Record<string, unknown>;
  try { saved = JSON.parse(raw) as Record<string, unknown>; } catch { return base; }
  if (!saved || typeof saved !== 'object' || saved.v !== 1) return base;
  const zone = typeof saved.zone === 'string' && zoneIds.has(saved.zone as ZoneId) ? (saved.zone as ZoneId) : base.zone;
  const open = strings(saved.open).filter((z): z is ZoneId => zoneIds.has(z as ZoneId));
  const openZones = [...new Set<ZoneId>([...base.open, ...open])];
  const shown = zone === 'gate' ? 'yard' : zone;
  return {
    ...base,
    // an edited save that names a zone it never unlocked starts at the default zone instead of a blank screen
    zone: openZones.includes(shown) ? shown : base.zone,
    open: openZones,
    found: strings(saved.found),
    clues: strings(saved.clues).filter((c): c is PalaceState['clues'][number] => /^c[1-4]$/.test(c)),
    relics: strings(saved.relics),
    items: strings(saved.items),
    solved: strings(saved.solved),
    visited: strings(saved.visited).length ? strings(saved.visited) : base.visited,
    node: typeof saved.node === 'string' ? saved.node : base.node,
    deadEnds: typeof saved.deadEnds === 'number' ? saved.deadEnds : 0,
    fx: typeof saved.fx === 'boolean' ? saved.fx : fxDefault,
    text: saved.text === true,
    ambience: saved.ambience !== false,
    sound: unit(saved.sound, base.sound),
    tone: unit(saved.tone, base.tone),
    muted: saved.muted === true,
    vibrate: saved.vibrate !== false,
    size: saved.size === 1 || saved.size === 2 ? saved.size : 0,
    visits: typeof saved.visits === 'number' && saved.visits >= 0 ? Math.floor(saved.visits) : 0,
  };
};

export const save = (s: PalaceState): void => { write(local(), storageKey, JSON.stringify(s)); };
export const introSeen = (): boolean => read(session(), introKey) === '1';
export const markIntroSeen = (): void => { write(session(), introKey, '1'); };
/** Reset: forget progress and the intro memory. */
export const clearAll = (): void => { write(local(), storageKey, null); write(session(), introKey, null); };

/** Front door: 'site' = the visitor chose to open the website directly next time. Reset progress keeps it. */
export const entryChoice = (): 'site' | 'palace' => (read(local(), entryKey) === 'site' ? 'site' : 'palace');
export const setEntryChoice = (v: 'site' | 'palace'): void => { write(local(), entryKey, v); };
/** This session already passed the front door: the home page will not send the visitor here again. */
export const markDoorPassed = (): void => { write(session(), doorKey, '1'); };
