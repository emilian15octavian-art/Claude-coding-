// 🔗 Link reader for the admin 🧠 Knowledge box: the band pastes only a link, the worker reads that ONE public page
// (on the band's click, never on a schedule) and hands its readable text to the existing insight pipeline.
// Polite by design: plain User-Agent naming the site, no cookies, no login, no retries, robots.txt respected,
// https only, private/internal hosts refused, at most 3 redirects, 10 s, 2 MB, text/html or text/plain only.
// Social video sites are never scraped: the band pastes their transcript instead (tactiq hint in the admin box).
const UA = 'BleedingDebts316-site/1.0 (+https://claude-coding.bleedingdebts316.workers.dev/; admin link reader)';
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const MAX_REDIRECTS = 3;
const SOCIAL = ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'instagram.com', 'tiktok.com', 'facebook.com', 'fb.com', 'fb.watch', 'x.com', 'twitter.com', 't.co'];
export const SOCIAL_MSG = 'YouTube, Instagram, TikTok, Facebook and X pages are not read automatically. Paste the transcript instead: for YouTube use tactiq.io/tools/youtube-transcript (paste the link, copy the text) or description → Show transcript.';

const onDomain = (host, d) => host === d || host.endsWith(`.${d}`);
export const isSocial = (host) => SOCIAL.some((d) => onDomain(host, d));

// Private, loopback, link-local, carrier-grade NAT, multicast/reserved IPv4 and the IPv6 equivalents; local names
export const isPrivateHost = (host) => {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h || !h.includes('.') && !h.includes(':')) return true; // bare names like "localhost", "intranet"
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain|home\.arpa)$/.test(h)) return true;
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  if (/^[\d.]+$/.test(h) || /^0x/i.test(h)) return true; // odd numeric forms (e.g. 2130706433, 0x7f.1) are never needed
  if (h.includes(':')) { // IPv6 literal
    if (h === '::' || h === '::1') return true;
    if (/^(fc|fd|fe[89ab]|ff)/.test(h)) return true; // unique-local, link-local, multicast
    const mapped = h.match(/^::ffff:(.+)$/);
    if (mapped) return mapped[1].includes('.') ? isPrivateHost(mapped[1]) : true;
    return false;
  }
  return false;
};

// Checks one URL before it is fetched (the first link and every redirect target)
const vet = (raw) => {
  let u;
  try { u = new URL(raw); } catch { return { error: 'That link is not a valid web address.' }; }
  if (u.protocol !== 'https:') return { error: 'Only https:// links are read (secure pages only).' };
  if (u.username || u.password) return { error: 'Links with a login inside them are not read.' };
  if (u.port && u.port !== '443') return { error: 'Links with an unusual port are not read.' };
  const host = u.hostname.toLowerCase();
  if (isSocial(host)) return { error: SOCIAL_MSG, social: true };
  if (isPrivateHost(host)) return { error: 'That link points to a private or internal address; only public web pages are read.' };
  u.hash = '';
  return { url: u, host };
};

// robots.txt: the "*" group (and any group naming this reader) decides; longest matching rule wins, Allow wins ties
export const robotsAllows = (txt, pathAndQuery) => {
  const groups = []; let cur = null; let lastWasAgent = false;
  for (const line of String(txt || '').split(/\r?\n/)) {
    const m = line.replace(/#.*/, '').trim().match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase(); const val = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase()); lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (key === 'allow' || key === 'disallow')) cur.rules.push({ allow: key === 'allow', path: val });
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a && a !== '*' && 'bleedingdebts316-site'.startsWith(a)));
  const rules = (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (!r.path) continue; // "Disallow:" (empty) allows everything
    const re = new RegExp(`^${r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`);
    if (!re.test(pathAndQuery)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
};

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', bull: '•', middot: '·', eacute: 'é', egrave: 'è', aacute: 'á', agrave: 'à', iacute: 'í', oacute: 'ó', uacute: 'ú', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', ccedil: 'ç', ntilde: 'ñ' };
export const decodeEntities = (s) => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] === '#') {
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  }
  return ENT[e.toLowerCase()] ?? all;
});

// Readable text from HTML: drops scripts, styles, navigation, footers and other chrome; prefers <article>, then <main>
export const extractText = (html) => {
  let h = String(html).replace(/<!--[\s\S]*?-->/g, ' ');
  const title = decodeEntities((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim()).slice(0, 120);
  for (const tag of ['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'nav', 'footer', 'header', 'aside', 'form', 'button', 'select', 'head']) {
    h = h.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}\\s*>`, 'gi'), ' ');
  }
  const pick = (tag) => [...h.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, 'gi'))].map((m) => m[1]).join('\n');
  const body = pick('article') || pick('main') || pick('body') || h;
  const text = decodeEntities(body
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/blockquote|\/section)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n[\s]*/g, '\n')
    .trim();
  return { title, text };
};

// Reads at most MAX_BYTES of a body; null when the page is bigger
const readCapped = async (res) => {
  if (!res.body) { const t = await res.text(); return t.length > MAX_BYTES ? null : t; }
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > MAX_BYTES) { try { await reader.cancel(); } catch { /* already closed */ } return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(n); let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.byteLength; }
  return new TextDecoder('utf-8').decode(all);
};

const get = (url, accept) => fetch(url, { method: 'GET', redirect: 'manual', credentials: 'omit', headers: { 'User-Agent': UA, Accept: accept }, signal: AbortSignal.timeout(TIMEOUT_MS) });

const robotsOk = async (u, cache) => {
  if (!cache.has(u.host)) {
    let txt = '';
    try {
      const r = await get(`https://${u.host}/robots.txt`, 'text/plain');
      if (r.ok) txt = (await readCapped(r)) || ''; // missing or unreadable robots.txt = no rules
    } catch { txt = ''; }
    cache.set(u.host, txt);
  }
  return robotsAllows(cache.get(u.host), `${u.pathname}${u.search}`);
};

// readLink(url) → { ok: true, text, title, host, url } or { ok: false, error, social? }
export const readLink = async (raw) => {
  let v = vet(String(raw || '').trim());
  if (v.error) return { ok: false, ...v };
  const robots = new Map();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await robotsOk(v.url, robots))) return { ok: false, error: `${v.host} asks robots not to read that page (robots.txt), so it was not read. Paste the text instead.` };
    let res;
    try { res = await get(v.url.toString(), 'text/html,text/plain;q=0.9'); } catch (e) {
      return { ok: false, error: e?.name === 'TimeoutError' ? `${v.host} did not answer within 10 seconds.` : `${v.host} could not be reached.` };
    }
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { ok: false, error: `${v.host} sent a redirect without a target.` };
      if (hop === MAX_REDIRECTS) return { ok: false, error: 'That link redirects more than 3 times; open it in a browser and paste the final address.' };
      const next = vet(new URL(loc, v.url).toString());
      if (next.error) return { ok: false, ...next };
      v = next; continue;
    }
    if (!res.ok) return { ok: false, error: `${v.host} answered ${res.status}; the page could not be read.` };
    const type = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    if (type !== 'text/html' && type !== 'text/plain') return { ok: false, error: `That link is not a web page or plain text (${type || 'unknown type'}); paste the text instead.` };
    if (Number(res.headers.get('content-length') || 0) > MAX_BYTES) return { ok: false, error: 'That page is larger than 2 MB; paste the part you need instead.' };
    const body = await readCapped(res);
    if (body === null) return { ok: false, error: 'That page is larger than 2 MB; paste the part you need instead.' };
    const { title, text } = type === 'text/html' ? extractText(body) : { title: '', text: body.replace(/[ \t]+/g, ' ').trim() };
    if (text.length <= 200) return { ok: false, error: `${v.host} has too little readable text (${text.length} characters; over 200 needed). It may need JavaScript or a login: paste the text instead.` };
    return { ok: true, text, title, host: v.host, url: v.url.toString() };
  }
  return { ok: false, error: 'That link redirects more than 3 times.' };
};
