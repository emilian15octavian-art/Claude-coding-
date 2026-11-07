// Shared by the fan wall (home) and the "Latest clips and reels" section (Videos page).
// Uploaded videos play from this website. Reels from Instagram, TikTok, YouTube or Facebook are a
// click-to-load facade: nothing is requested from those platforms until the visitor taps play (GDPR).
export type Embed = { service: string; url: string; src: string; vertical: boolean };
export type Video = { src: string; type: string; vertical: boolean };
export type MediaPost = { id: string; text: string; image: string | null; video: Video | null; embed: Embed | null };
export type MediaMsgs = { play: string; openOn: string; loadNote: string; video: string };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, text?: string) => {
  const e = document.createElement(tag);
  for (const [a, v] of Object.entries(props)) e.setAttribute(a, v);
  if (text != null) e.textContent = text;
  return e;
};

export const mediaEl = (post: MediaPost, m: MediaMsgs): HTMLElement | null => {
  if (post.video) {
    const box = el('div', { class: `media${post.video.vertical ? ' vertical' : ''}` });
    const v = el('video', { controls: '', playsinline: '', preload: 'metadata', 'aria-label': m.video });
    v.append(el('source', { src: post.video.src, type: post.video.type === 'video/quicktime' ? 'video/mp4' : post.video.type }));
    box.append(v);
    return box;
  }
  if (post.embed) {
    const e = post.embed;
    const wrap = el('div', { class: 'media-wrap' });
    const box = el('div', { class: `media facade${e.vertical ? ' vertical' : ''}`, 'data-service': e.service.toLowerCase() });
    const btn = el('button', { type: 'button', class: 'media-play' });
    const icon = el('span', { class: 'media-icon', 'aria-hidden': 'true' }, '▶');
    const txt = el('span', { class: 'media-text' });
    txt.append(el('span', { class: 'media-label' }, m.play.replace('{service}', e.service)), el('span', { class: 'media-note' }, m.loadNote.replace('{service}', e.service)));
    btn.append(icon, txt);
    btn.addEventListener('click', () => {
      const f = el('iframe', { src: e.src, title: `${e.service}: ${post.text.slice(0, 60) || m.video}`, allow: 'autoplay; encrypted-media; fullscreen; picture-in-picture', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin', loading: 'lazy' });
      box.replaceChildren(f);
      box.classList.remove('facade');
      f.focus();
    });
    box.append(btn);
    const link = el('a', { class: 'media-link', href: e.url, rel: 'noopener noreferrer', target: '_blank' }, m.openOn.replace('{service}', e.service));
    wrap.append(box, link);
    return wrap;
  }
  return null;
};
