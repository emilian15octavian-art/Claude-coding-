// What keeps moving when nobody can see it, and what never stops.
// Ghost Studio by Federico Vietti (@effe-exe), CC BY 4.0.
//
// Paste into the page (console, or the browser tool's JavaScript call), then run:
//   await motionCheck()
// It scrolls through the page, waits at each stop, and puts you back where you were. Changes nothing.
//   offscreen  CSS, transition and Web Animations running on elements outside the window
//   endless    animations that repeat for ever, on screen or not
//   frames     requestAnimationFrame calls per second while idle: about 60 per loop at 60 Hz, 0 is best
// It can't see loops inside workers, or in code that saved requestAnimationFrame before this ran.

globalThis.motionCheck = async function motionCheck({ stops = 5, settle = 1500, sample = 1000 } = {}) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  if (document.hidden) return { error: 'The page is hidden, so animations are frozen. Bring it to the front.' };
  const name = (el, pseudo) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + [...el.classList].slice(0, 2).map((c) => `.${c}`).join('') + (pseudo ?? '');
  const roots = (root) => [root, ...[...root.querySelectorAll('*')].filter((el) => el.shadowRoot).flatMap((el) => roots(el.shadowRoot))];
  const read = () => {
    const seen = new Set(roots(document).flatMap((root) => root.getAnimations({ subtree: true })));
    return [...seen].filter((a) => a.playState === 'running' && a.effect?.target).map((a) => {
      const el = a.effect.target, b = el.getBoundingClientRect();
      return {
        what: `${name(el, a.effect.pseudoElement)} ${a.animationName ?? a.transitionProperty ?? a.id ?? ''}`.trim(),
        offscreen: b.bottom <= 0 || b.top >= innerHeight || b.right <= 0 || b.left >= innerWidth,
        endless: a.effect.getComputedTiming().iterations === Infinity,
      };
    });
  };
  const tally = (list) => Object.entries(Object.groupBy(list, (a) => a.what)).map(([what, all]) => `${what} x${all.length}`);
  const from = scrollY, real = globalThis.requestAnimationFrame, report = [];
  let frames = 0;
  globalThis.requestAnimationFrame = (fn) => { frames++; return real.call(globalThis, fn); };
  try {
    for (let i = 0; i < stops; i++) {
      const top = Math.round((document.documentElement.scrollHeight - innerHeight) * (stops > 1 ? i / (stops - 1) : 0));
      scrollTo({ top, behavior: 'instant' });
      await wait(settle);
      frames = 0;
      const start = performance.now();
      await wait(sample);
      const list = read();
      report.push({
        at: `${top}px`, running: list.length,
        offscreen: tally(list.filter((a) => a.offscreen)), endless: tally(list.filter((a) => a.endless)),
        frames: Math.round(frames / (performance.now() - start) * 1000),
      });
    }
  } finally {
    globalThis.requestAnimationFrame = real;
    scrollTo({ top: from, behavior: 'instant' });
  }
  return report;
};
