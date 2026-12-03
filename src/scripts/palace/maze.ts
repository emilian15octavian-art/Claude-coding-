// The Palace, Zone 2: the Killer Maze. A node graph with fog of war (you see where you have been and the junctions
// next to you), alcoves with clues / relic fragments / the hook clip, a Stage Door that needs enough clues, and a hint
// pulse after idling or hitting dead ends, so nobody gets stuck on a phone.
import { clues, maze, relicsNeeded, type MazeNode, type PalaceState } from '../../data/palaceWorld';

export type Dir = 'n' | 'e' | 's' | 'w';
const delta: Record<Dir, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const byId = new Map(maze.nodes.map((n) => [n.id, n]));
const links = new Map<string, string[]>(maze.nodes.map((n) => [n.id, []]));
for (const [a, b] of maze.edges) { links.get(a)!.push(b); links.get(b)!.push(a); }
export const neighbours = (id: string) => links.get(id) ?? [];
export const isNode = (id: string) => byId.has(id);
export const step = (from: string, dir: Dir): string | null => {
  const f = byId.get(from); if (!f) return null;
  const [dc, dr] = delta[dir];
  return neighbours(from).find((id) => { const n = byId.get(id)!; return n.c === f.c + dc && n.r === f.r + dr; }) ?? null;
};
/** Next node on the shortest path from `from` to the nearest node that satisfies `goal`. */
export const nextToward = (from: string, goal: (n: MazeNode) => boolean): string | null => {
  const prev = new Map<string, string | null>([[from, null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur !== from && goal(byId.get(cur)!)) {
      let s = cur; while (prev.get(s) !== from) s = prev.get(s)!; return s;
    }
    for (const nb of neighbours(cur)) if (!prev.has(nb)) { prev.set(nb, cur); queue.push(nb); }
  }
  return null;
};

export interface MazeHooks {
  S: Record<string, string>;
  fmt: (key: string, vars?: Record<string, string | number>) => string;
  say: (lines: string[], actions?: Array<{ label: string; run: () => void }>) => void;
  save: () => void;
  clueText: (id: string) => string;
  playHook: () => void;
  openBackstage: () => void;
  updateInventory: () => void;
  /** something new was picked up at this junction (fly-to-inventory, chime, progress) */
  found: (from: HTMLElement, icon: string) => void;
  /** a tap on a junction or the arrow pad */
  tap: () => void;
  /** every relic found: the epilogue card opens */
  epilogue: () => void;
}

export const createMaze = (root: HTMLElement, state: PalaceState, h: MazeHooks) => {
  const zone = root.querySelector<HTMLElement>('[data-zone="maze"]')!;
  const buttons = new Map([...zone.querySelectorAll<HTMLButtonElement>('[data-node]')].map((b) => [b.dataset.node!, b]));
  const lines = [...zone.querySelectorAll<SVGLineElement>('[data-edge]')];
  const pads = [...zone.querySelectorAll<HTMLButtonElement>('[data-move]')];
  const order = maze.nodes.map((n) => n.id);
  let idle = 0;
  let timer = 0;
  if (!isNode(state.node)) state.node = maze.start;
  for (const b of buttons.values()) { b.style.setProperty('--c', b.dataset.c!); b.style.setProperty('--r', b.dataset.r!); }

  const iconOf = (n: MazeNode, seen: boolean) => {
    if (n.id === state.node) return '●';
    if (n.id === maze.door) return '🚪';
    if (!seen) return '·';
    if (n.clue) return state.clues.includes(n.clue) ? '📜' : '?';
    if (n.relic) return '🧩';
    if (n.hook) return '🔊';
    return '○';
  };
  const target = () => (state.clues.length >= maze.cluesNeeded
    ? nextToward(state.node, (n) => n.id === maze.door)
    : nextToward(state.node, (n) => !!n.clue && !state.clues.includes(n.clue)));
  const clearPulse = () => { for (const b of [...buttons.values(), ...pads]) b.classList.remove('pulse'); };
  /** pulse the next junction (and its arrow); returns the direction of that step */
  const showHint = (): Dir | null => {
    clearPulse();
    const nxt = target();
    if (!nxt) return null;
    buttons.get(nxt)?.classList.add('pulse');
    const f = byId.get(state.node)!, n = byId.get(nxt)!;
    const dir = (Object.keys(delta) as Dir[]).find((d) => delta[d][0] === n.c - f.c && delta[d][1] === n.r - f.r) ?? null;
    if (dir) zone.querySelector(`[data-move="${dir}"]`)?.classList.add('pulse');
    return dir;
  };

  const render = () => {
    const near = new Set(neighbours(state.node));
    const visited = new Set(state.visited);
    for (const [id, b] of buttons) {
      const n = byId.get(id)!;
      const seen = visited.has(id), adj = near.has(id), here = id === state.node;
      b.hidden = !(seen || adj || here);
      b.classList.toggle('here', here); b.classList.toggle('seen', seen && !here); b.classList.toggle('near', adj && !seen);
      b.disabled = !(adj || here);
      b.querySelector('.node-icon')!.textContent = iconOf(n, seen);
      const parts = [h.fmt('node', { n: order.indexOf(id) + 1 })];
      if (id === maze.door) parts.push(h.S.stageDoor);
      if (here) parts.push(h.S.nodeHere); else if (seen) parts.push(h.S.nodeVisited);
      if (seen && (n.clue || n.relic || n.hook)) parts.push(h.S.nodeAlcove);
      b.querySelector('[data-node-name]')!.textContent = parts.join(', ');
      if (here) b.setAttribute('aria-current', 'location'); else b.removeAttribute('aria-current');
    }
    for (const l of lines) {
      const [a, b] = l.dataset.edge!.split('-');
      const lit = (visited.has(a) || a === state.node) && (visited.has(b) || b === state.node);
      const dim = !lit && (a === state.node || b === state.node);
      l.classList.toggle('lit', lit); l.classList.toggle('dim', dim);
    }
    for (const p of pads) p.disabled = !step(state.node, p.dataset.move as Dir);
  };

  const arrive = (id: string) => {
    const n = byId.get(id)!;
    const out: string[] = [];
    const actions: Array<{ label: string; run: () => void }> = [];
    let picked = false;
    if (n.clue && !state.clues.includes(n.clue)) {
      state.clues.push(n.clue); picked = true;
      out.push(h.fmt('clueFound', { n: state.clues.length, total: Object.keys(clues).length }), h.clueText(n.clue));
    } else if (n.clue) out.push(h.clueText(n.clue));
    if (n.relic && !state.relics.includes(id)) {
      state.relics.push(id); picked = true;
      out.push(h.fmt('relicFound', { n: state.relics.length, total: relicsNeeded }));
      if (state.relics.length >= relicsNeeded && !state.items.includes('medallion')) { state.items.push('medallion'); out.push(h.S.relicDone); window.setTimeout(h.epilogue, 900); }
    }
    if (n.hook) { out.push(h.S.hookAlcove); h.playHook(); }
    if (id === maze.door) {
      if (state.clues.length >= maze.cluesNeeded) actions.push({ label: h.S.doorOpen, run: h.openBackstage });
      else out.push(h.fmt('doorNeed', { n: state.clues.length, need: maze.cluesNeeded }));
    }
    if (!out.length && neighbours(id).length === 1 && id !== maze.start) { state.deadEnds++; out.push(h.S.deadEnd); }
    if (!out.length && !actions.length) out.push(h.fmt('node', { n: order.indexOf(id) + 1 }));
    h.say(out, actions);
    h.updateInventory();
    if (picked) h.found(buttons.get(id)!, n.relic ? '🧩' : '📜');
  };

  const go = (id: string | null) => {
    if (!id || !neighbours(state.node).includes(id)) return false;
    state.node = id;
    if (!state.visited.includes(id)) state.visited.push(id);
    idle = 0;
    clearPulse();
    render();
    arrive(id);
    if (state.deadEnds >= maze.hintAfterDeadEnds) showHint();
    h.save();
    return true;
  };

  for (const [id, b] of buttons) b.addEventListener('click', () => { h.tap(); if (id === state.node) arrive(id); else go(id); });
  for (const p of pads) p.addEventListener('click', () => { h.tap(); go(step(state.node, p.dataset.move as Dir)); });
  const keys: Record<string, Dir> = { ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e', w: 'n', W: 'n', s: 's', S: 's', a: 'w', A: 'w', d: 'e', D: 'e' };
  const onKey = (e: KeyboardEvent) => {
    if (zone.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, select, dialog[open]')) return;
    const dir = keys[e.key];
    if (!dir) return;
    e.preventDefault();
    if (go(step(state.node, dir))) buttons.get(state.node)?.focus({ preventScroll: true });
  };
  document.addEventListener('keydown', onKey);

  return {
    render,
    hint: showHint,
    /** the junction the hint ladder points at (changes when the player moves on) */
    target: () => `${state.node}>${target() ?? ''}`,
    clearPulse,
    enter() {
      render();
      window.clearInterval(timer);
      idle = 0;
      timer = window.setInterval(() => { if (zone.hidden) return; idle++; if (idle === maze.hintAfterSeconds) showHint(); }, 1000);
      arrive(state.node);
    },
    leave() { window.clearInterval(timer); clearPulse(); },
  };
};
