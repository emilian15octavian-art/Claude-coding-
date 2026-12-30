// <rise-text> - text that rises letter by letter out of a hidden edge, once, when it comes into view.
// Ghost Studio components by Federico Vietti (@effe-exe), CC BY 4.0. No dependencies.
//
// <h1><rise-text>Cook what she cooked</rise-text></h1>
// Attributes: by ("letter" or "word"), delay (ms). Screen readers get the original sentence.

const sheet = `
:host { display: inline; position: relative; }
.real { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.word { display: inline-block; overflow: hidden; vertical-align: bottom; padding: .08em .06em .16em; margin: -.08em -.06em -.16em; }
.bit { display: inline-block; }
@media (prefers-reduced-motion: no-preference) {
  .wait .bit { transform: translateY(115%) rotate(5deg); opacity: 0; }
  .go .bit { animation: rise .85s cubic-bezier(.16, 1, .3, 1) backwards; animation-delay: calc(var(--delay) + var(--i) * var(--gap)); transform-origin: 50% 100%; }
  @keyframes rise { from { transform: translateY(115%) rotate(5deg); opacity: 0; } }
}`;
// These scripts join their letters, so they are only ever split by word.
const JOINED = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Mongolian}]/u;

class RiseText extends (globalThis.HTMLElement ?? class {}) {
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).innerHTML = `<style>${sheet}</style><span class="real"><slot></slot></span><span aria-hidden="true" class="wait"></span>`;
    this.view = this.shadowRoot.querySelector('[aria-hidden]');
    this.#split();
    this.changes = new MutationObserver(() => this.#split());
    this.changes.observe(this, { childList: true, characterData: true, subtree: true });
    this.watcher = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      this.view.className = 'go'; this.watcher.disconnect();
    }, { threshold: .2 });
    this.watcher.observe(this.view);
  }
  disconnectedCallback() { this.changes?.disconnect(); this.watcher?.disconnect(); }

  #split() {
    const text = this.textContent.trim().replace(/\s+/g, ' ');
    const byWord = this.getAttribute('by') === 'word' || JOINED.test(text);
    const cut = (word) => byWord ? [word]
      : globalThis.Intl?.Segmenter ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(word)].map((s) => s.segment) : [...word];
    let i = 0;
    const total = byWord ? text.split(' ').length : text.length;
    this.view.style.setProperty('--gap', `${Math.min(byWord ? 45 : 22, 700 / total)}ms`);
    this.view.style.setProperty('--delay', `${parseFloat(this.getAttribute('delay')) || 0}ms`);
    this.view.replaceChildren(...text.split(' ').flatMap((word, n) => {
      const box = Object.assign(document.createElement('span'), { className: 'word' });
      box.append(...cut(word).map((part) => {
        const bit = Object.assign(document.createElement('span'), { className: 'bit', textContent: part });
        bit.style.setProperty('--i', i++);
        return bit;
      }));
      return n ? [' ', box] : [box];
    }));
  }
}
globalThis.customElements?.get('rise-text') ?? globalThis.customElements?.define('rise-text', RiseText);
