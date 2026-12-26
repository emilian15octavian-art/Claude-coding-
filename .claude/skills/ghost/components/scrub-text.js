// <scrub-text> - a passage that darkens word by word as it is scrolled through, and lightens on the way back.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <p><scrub-text>We started with one table and <em>no menu</em>.</scrub-text></p>
// Style: --unread, the colour of words still to come (38% of the text colour).
// It paints with the CSS Custom Highlight API and never touches the text, so links, emphasis, selection and screen
// readers work as normal. Without support, or with reduced motion, the text is simply there.

const NAME = 'ghost-unread', all = new Map(), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const able = !!globalThis.CSS?.highlights && !!globalThis.Highlight;
let styled = false, frame = 0;

function ready() {
  if (styled) return;
  styled = true;
  const css = new CSSStyleSheet();
  css.replaceSync(`::highlight(${NAME}) { color: var(--unread, color-mix(in srgb, currentColor 38%, transparent)); }`);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, css];
}
function words(root) {
  const list = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(/\S+/g)) {
    const r = new Range(); r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + m[0].length); list.push(r);
  }
  return list;
}
// One highlight serves every element on the page. Reading runs from 85% to 40% of the way down the window.
function paint() {
  frame = 0;
  const unread = [];
  if (!calm.matches) for (const [el, list] of all) {
    const b = el.getBoundingClientRect(), from = innerHeight * .85, to = innerHeight * .4;
    // The end of the page always counts as read, or a last paragraph could stay pale for ever.
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const rest = list.slice(end ? list.length : Math.round(Math.min(1, Math.max(0, (from - b.top) / (b.height + from - to))) * list.length));
    // One range per run of text, spaces included, so the underline of a link doesn't break between words.
    rest.forEach((r, i) => {
      if (i && rest[i - 1].startContainer === r.startContainer) return;
      const run = r.cloneRange(); run.setEnd(r.startContainer, r.startContainer.length); unread.push(run);
    });
  }
  if (unread.length) CSS.highlights.set(NAME, new Highlight(...unread)); else CSS.highlights.delete(NAME);
}
const wake = () => { frame ||= requestAnimationFrame(paint); };

class ScrubText extends (globalThis.HTMLElement ?? class {}) {
  connectedCallback() {
    this.style.display ||= 'inline-block';
    if (!able) return;
    ready();
    if (!all.size) { addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake); calm.addEventListener('change', wake); }
    const read = () => { all.set(this, words(this)); wake(); };
    read();
    this.changes = new MutationObserver(read);
    this.changes.observe(this, { childList: true, characterData: true, subtree: true });
  }
  disconnectedCallback() {
    this.changes?.disconnect(); all.delete(this);
    if (!able) return;
    if (!all.size) { removeEventListener('scroll', wake); removeEventListener('resize', wake); calm.removeEventListener('change', wake); }
    wake();
  }
}
globalThis.customElements?.get('scrub-text') ?? globalThis.customElements?.define('scrub-text', ScrubText);
