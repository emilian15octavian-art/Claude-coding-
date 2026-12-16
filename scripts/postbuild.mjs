/**
 * Runs after `astro build`:
 *  1. Moves each language's 404 page to /xx/404.html (Cloudflare Pages serves the closest 404.html).
 *  2. Builds the Content-Security-Policy with hashes of the few inline scripts/styles and writes _headers.
 *  3. Writes page-hashes.json (used to tell search engines only about pages that changed, via IndexNow).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dist = process.env.OUT_DIR || 'dist';
const langs = ['en', 'fr', 'ro', 'it', 'es', 'ar', 'ru', 'el'];

// 1. Language 404 pages
for (const l of langs) {
  const dir = path.join(dist, l, '404');
  if (fs.existsSync(path.join(dir, 'index.html'))) {
    fs.renameSync(path.join(dir, 'index.html'), path.join(dist, l, '404.html'));
    fs.rmSync(dir, { recursive: true });
  }
}

// Collect all HTML files
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const htmlFiles = walk(dist).filter((f) => f.endsWith('.html'));

// 2. CSP hashes for inline <script> (executable only) and <style>
const sha = (s) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`;
const scriptHashes = new Set();
const styleHashes = new Set();
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] ?? '';
    if (/\bsrc=/.test(attrs)) continue;
    if (/type="application\/(ld\+)?json"/.test(attrs)) continue; // data blocks are not executed
    if (m[2].trim()) scriptHashes.add(sha(m[2]));
  }
  for (const m of html.matchAll(/<style(\s[^>]*)?>([\s\S]*?)<\/style>/g)) styleHashes.add(sha(m[2]));
}

const CSP = {
  'default-src': ["'self'"],
  'script-src': ["'self'", ...scriptHashes, 'https://challenges.cloudflare.com', 'https://static.cloudflareinsights.com'],
  'style-src': ["'self'", ...styleHashes],
  'style-src-attr': ["'unsafe-inline'"], // Cloudflare Turnstile sets inline style attributes on its widget
  'img-src': ["'self'", 'data:', 'blob:'], // blob: = previews in the admin video editor
  'font-src': ["'self'"],
  'connect-src': ["'self'", 'https://cloudflareinsights.com', 'https://challenges.cloudflare.com', 'https://api.web3forms.com'],
  'frame-src': ['https://www.youtube-nocookie.com', 'https://bandcamp.com', 'https://w.soundcloud.com', 'https://challenges.cloudflare.com', 'https://www.instagram.com', 'https://www.tiktok.com', 'https://www.facebook.com'],
  'form-action': ["'self'", 'https://*.sibforms.com', 'https://api.web3forms.com'],
  'media-src': ["'self'", 'blob:'],
  'manifest-src': ["'self'"],
  'worker-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'frame-ancestors': ["'none'"],
  'upgrade-insecure-requests': [],
};
const csp = Object.entries(CSP).map(([k, v]) => [k, ...v].join(' ')).join('; ');
if (csp.length > 1900) {
  console.error(`✖ CSP is ${csp.length} characters; Cloudflare allows about 2000. Reduce inline scripts/styles.`);
  process.exit(1);
}
// /admin/ only: the same policy plus 'wasm-unsafe-eval' for the Photo Lab's self-hosted AI hi-res (onnxruntime-web in
// /admin/sr-worker.js, which gets this header too). connect-src and worker-src stay 'self'.
const cspAdmin = csp.replace(/script-src /, "script-src 'wasm-unsafe-eval' ");
if (cspAdmin.length > 1900) {
  console.error(`✖ The /admin/ CSP is ${cspAdmin.length} characters; Cloudflare allows about 2000. Reduce inline scripts/styles.`);
  process.exit(1);
}
const headersFile = path.join(dist, '_headers');
fs.writeFileSync(headersFile, fs.readFileSync(headersFile, 'utf8').replace('__CSP_ADMIN__', cspAdmin).replace('__CSP__', csp));

// 3. Per-page content hashes (for IndexNow change detection)
const hashes = {};
for (const f of htmlFiles) {
  const rel = '/' + path.relative(dist, f).replace(/\\/g, '/').replace(/index\.html$/, '');
  if (rel.endsWith('404.html')) continue;
  hashes[rel] = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 16);
}
fs.writeFileSync(path.join(dist, 'page-hashes.json'), JSON.stringify(hashes, null, 0));

// 4. Offline cache version = this build: visitors' phones drop old cached pages after every update
{
  const sw = path.join(dist, 'sw.js');
  if (fs.existsSync(sw)) {
    const v = crypto.createHash('sha256').update(JSON.stringify(hashes)).digest('hex').slice(0, 10);
    fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace("const VERSION = 'bd316-v1';", `const VERSION = 'bd316-${v}';`));
  }
}

// 5. Cache-bust the Clipper tool's own scripts so a fix always reaches the browser (the HTML is served no-cache,
//    so versioned script URLs force a fresh fetch instead of a stale cached copy).
{
  const clip = path.join(dist, 'tools/clipper/index.html');
  if (fs.existsSync(clip)) {
    const v = crypto.createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 8);
    let html = fs.readFileSync(clip, 'utf8');
    html = html.replace(/(src=")(vendor\/util\.js|vendor\/ffmpeg\.js|build\.js|fast\.js|clipper\.js)(")/g, `$1$2?v=${v}$3`);
    fs.writeFileSync(clip, html);
  }
  // and the fan pass page
  const fanp = path.join(dist, 'fan/index.html');
  if (fs.existsSync(fanp)) {
    const v = crypto.createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 8);
    fs.writeFileSync(fanp, fs.readFileSync(fanp, 'utf8').replace(/((?:src|href)=")(fanpass\.js|fan\.js|fan\.css)(")/g, `$1$2?v=${v}$3`));
  }
  // same for the games page
  const play = path.join(dist, 'play/index.html');
  if (fs.existsSync(play)) {
    const v = crypto.createHash('sha256').update(String(Date.now())).digest('hex').slice(0, 8);
    let html = fs.readFileSync(play, 'utf8');
    html = html.replace(/((?:src|href)=")(chip\.js|sprites\.js|games\.js|games2\.js|play\.css)(")/g, `$1$2?v=${v}$3`);
    fs.writeFileSync(play, html);
  }
}

// a plain "stored" zip (photos, PNGs and PDFs do not shrink further), with CRC-32 as the format requires
const writeZip = (out, files) => {
  const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const parts = [], central = []; let off = 0;
  for (const [name, data] of files) {
    const nm = Buffer.from(name), crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nm, data); central.push(ch, nm); off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.concat([...parts, cd, end]));
};

// 7. Press kit: everything a journalist needs in ONE zip (no PDFs): hi-res photo, logos, QR codes, bios and facts.
{
  const proot = process.cwd(), out = path.join(dist, 'press', 'bleeding-debts-316-press-kit.zip');
  const files = [];
  const addFile = (name, file) => { if (fs.existsSync(file)) files.push([name, fs.readFileSync(file)]); };
  addFile('photos/bleeding-debts-316-press-photo-1.jpg', path.join(proot, 'src/assets/images/press/press-photo-1.jpg'));
  for (const f of fs.existsSync(path.join(proot, 'public/press/logo')) ? fs.readdirSync(path.join(proot, 'public/press/logo')) : []) addFile(`logos/${f}`, path.join(proot, 'public/press/logo', f));
  for (const f of fs.readdirSync(path.join(proot, 'public/press')).filter((f) => /qr.*\.(png|svg)$/.test(f))) addFile(`qr-codes/${f}`, path.join(proot, 'public/press', f));
  try {
    const band = JSON.parse(fs.readFileSync(path.join(proot, 'src/content/band/band.json'), 'utf8'));
    const en = (v) => (typeof v === 'object' && v ? v.en ?? Object.values(v)[0] : v) ?? '';
    const bio = fs.readFileSync(path.join(proot, 'src/content/pages/en/bio.md'), 'utf8').replace(/^---[\s\S]*?---\s*/, '');
    const members = fs.readdirSync(path.join(proot, 'src/content/members')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(proot, 'src/content/members', f), 'utf8'))).sort((a, b) => a.order - b.order);
    const facts = [`Bleeding Debts 316`, `Genre: ${(band.genre || []).join(', ')}`, `From: ${[band.city, band.countryCode].filter(Boolean).join(', ')}`, band.foundingYear ? `Founded: ${band.foundingYear}` : '',
      `Members: ${members.map((m) => `${m.name} (${en(m.role)})${m.instagram ? ' ' + m.instagram : ''}`).join('; ')}`, `Website: https://bleedingdebts316.com`,
      ...Object.entries(band.profiles || {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n');
    files.push(['README.txt', Buffer.from(`Bleeding Debts 316: press kit\n\nFree to use for coverage of the band; please credit "Bleeding Debts 316" for photos.\nFolders: photos/, logos/, qr-codes/. Texts: short-bio.txt, long-bio.txt, facts.txt.\n`)]);
    files.push(['short-bio.txt', Buffer.from(en(band.shortBio) + '\n')]);
    files.push(['long-bio.txt', Buffer.from(bio.trim() + '\n')]);
    files.push(['facts.txt', Buffer.from(facts + '\n')]);
  } catch (e) { console.warn('postbuild: press kit texts skipped:', e.message); }
  writeZip(out, files);
}

// 7b. PVC sticker print kit for the QR code (src/assets/press/sticker-kit, made by scripts/tools/make-sticker-kit.mjs:
//     print PDFs with bleed + pure-K black, die-cut lines, vector + PNG masters, README for the printer)
{
  const kit = path.join(process.cwd(), 'src/assets/press/sticker-kit');
  if (fs.existsSync(kit)) writeZip(path.join(dist, 'press', 'bleeding-debts-316-qr-sticker-kit.zip'), fs.readdirSync(kit).sort().map((f) => [`BD316-QR-sticker-print-kit/${f}`, fs.readFileSync(path.join(kit, f))]));
}

// 6. Version stamp: which commit is live and when it was built. The admin page shows it, the hive's Tester reads it,
//    and after a push Claude compares it with the pushed commit to know the change is really live.
{
  let commit = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || '';
  if (!commit) { try { commit = (await import('node:child_process')).execSync('git rev-parse HEAD', { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { commit = ''; } }
  let subject = ''; try { subject = (await import('node:child_process')).execSync('git log -1 --format=%s', { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().slice(0, 200); } catch { subject = ''; }
  fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ commit: commit.slice(0, 40), short: commit.slice(0, 7), subject, built: new Date().toISOString() }));
}

// 8. Holy Ghost cyber-security library for the admin panel: one source (.claude/shield/cyber-resources.json, also copied
//    by the Holy Ghost installers), served next to the admin page (noindex, behind the admin login UI).
{
  const src = path.join(process.cwd(), '.claude/shield/cyber-resources.json');
  if (fs.existsSync(src)) { fs.mkdirSync(path.join(dist, 'admin', 'data'), { recursive: true }); fs.copyFileSync(src, path.join(dist, 'admin', 'data', 'cyber-resources.json')); }
}

console.log(`postbuild: ${htmlFiles.length} HTML files, ${scriptHashes.size} inline script(s), ${styleHashes.size} inline style(s), CSP ${csp.length} chars`);
