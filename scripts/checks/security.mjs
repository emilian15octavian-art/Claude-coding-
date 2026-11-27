// Check 10: security. Dependency audit + the _headers file has the required headers and a valid CSP.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { dist, requireDist, result, root, walk } from './lib.mjs';

const r = result('security', 'Security: dependencies, security headers, no secrets');
requireDist(r);
// In the deploy gate (npm run check:deploy) the audit is informational: a new advisory in a build tool must not block
// an urgent content update. It is still a hard error in `npm run check` (run before every push).
const auditBlocks = process.env.DEPLOY_GATE !== '1';
const audit = spawnSync('npm', ['audit', '--audit-level=high', '--json'], { encoding: 'utf8', shell: process.platform === 'win32' });
try {
  const j = JSON.parse(audit.stdout || '{}');
  const v = j.metadata?.vulnerabilities ?? {};
  if ((v.high ?? 0) + (v.critical ?? 0) > 0) (auditBlocks ? r.error : r.note)(`npm audit: ${v.high ?? 0} high and ${v.critical ?? 0} critical vulnerabilities in dependencies`, 'Run `npm audit fix`. If that cannot fix it, wait for the Dependabot pull request or update the package named in `npm audit`.');
  if ((v.moderate ?? 0) + (v.low ?? 0) > 0) r.note(`npm audit: ${v.moderate ?? 0} moderate / ${v.low ?? 0} low (build-time only tools; not shipped to visitors).`);
} catch { r.note('npm audit could not run (offline?).'); }

const hf = path.join(dist, '_headers');
if (!fs.existsSync(hf)) r.error('dist/_headers is missing', 'public/_headers must exist; it is copied into the build.');
else {
  const h = fs.readFileSync(hf, 'utf8');
  const need = ['Strict-Transport-Security', 'X-Content-Type-Options: nosniff', 'Referrer-Policy', 'Permissions-Policy', 'Content-Security-Policy', 'X-Frame-Options'];
  for (const n of need) if (!h.includes(n)) r.error(`_headers is missing ${n}`, 'Restore it in public/_headers.');
  if (h.includes('__CSP__')) r.error('_headers still contains the __CSP__ placeholder', 'scripts/postbuild.mjs did not run. Use `npm run build`, not `astro build`.');
  const csp = h.match(/Content-Security-Policy: (.+)/)?.[1] ?? '';
  for (const d of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'"]) if (!csp.includes(d)) r.error(`CSP is missing "${d}"`);
  if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) r.error("CSP allows 'unsafe-inline' or 'unsafe-eval' scripts", 'Inline scripts are allowed by hash automatically; remove the unsafe keyword.');
  for (const line of h.split('\n')) if (line.length > 2000) r.error(`_headers has a line of ${line.length} characters (Cloudflare limit is 2000)`);
  if (!/^\/\*$/m.test(h)) r.error('_headers has no rule for /*');
  // the Today widget's compass needs the motion sensors for the site's own pages (and nothing else may get them)
  const pp = h.match(/Permissions-Policy: (.+)/)?.[1] ?? '';
  for (const s of ['accelerometer', 'gyroscope', 'magnetometer']) if (!new RegExp(`${s}=\\(self\\)`).test(pp)) r.error(`Permissions-Policy blocks ${s}: the compass on /today/ cannot work`, `Set ${s}=(self) in public/_headers.`);
  for (const s of ['camera', 'microphone', 'payment']) if (!new RegExp(`${s}=\\(\\)`).test(pp)) r.error(`Permissions-Policy should keep ${s} switched off`, `Set ${s}=() in public/_headers.`);
}
if (fs.existsSync(hf)) { // /admin/ alone may run WebAssembly (the Photo Lab's AI hi-res); the rest of the site may not
  const h = fs.readFileSync(hf, 'utf8'), site = h.match(/Content-Security-Policy: (.+)/)?.[1] ?? '';
  const admin = (/^\/admin\/\*\n(?:[ \t]+.*\n)*?[ \t]+Content-Security-Policy: (.+)$/m.exec(h) || [])[1] ?? '';
  if (site.includes('wasm-unsafe-eval')) r.error("The site-wide CSP allows 'wasm-unsafe-eval'", 'Only the /admin/* rule (scripts/postbuild.mjs → cspAdmin) may have it.');
  if (!/script-src[^;]*'wasm-unsafe-eval'/.test(admin)) r.error("The /admin/* CSP is missing or has no 'wasm-unsafe-eval': the Photo Lab's AI hi-res cannot start", 'Keep the /admin/* block in public/_headers and __CSP_ADMIN__ in scripts/postbuild.mjs.');
  if (admin.includes('__CSP_ADMIN__')) r.error('_headers still contains the __CSP_ADMIN__ placeholder', 'Use `npm run build`.');
  if (/script-src[^;]*'unsafe-(inline|eval)'/.test(admin)) r.error("The /admin/* CSP allows 'unsafe-inline' or 'unsafe-eval' scripts");
  for (const d of ["connect-src 'self'", "worker-src 'self'", "default-src 'self'", "frame-ancestors 'none'"]) if (admin && !admin.includes(d)) r.error(`The /admin/* CSP is missing "${d}"`);
  if (/worker-src[^;]*blob:/.test(admin)) r.error('The /admin/* CSP allows blob: workers', 'The AI worker is a same-origin file; keep worker-src \'self\'.');
}
// Vendored AI hi-res files (SECURITY_AUDIT.md row "onnxruntime-web 1.31.1"): byte-for-byte the audited copies
// (the .wasm.gz is compared after unzipping). Updating them = a new audit row first.
const VENDOR = {
  'ort.wasm.min.mjs': 'c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234',
  'ort-wasm-simd-threaded.mjs': '30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3',
  'ort-wasm-simd-threaded.wasm.gz': '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d',
  'real_esrgan_general_x4v3.onnx': 'ca44c913c9669c5e656d25bc900da6856e828b98422c17f31ddec69d99b331a0',
  'real_esrgan_general_x4v3.data': '512d0ec9940c2e9d85d27f2952f12a0b77b7841dc22df4ce9f3ea458bc98f37f',
};
const vdir = path.join(root, 'public/admin/vendor/ort');
for (const [f, want] of Object.entries(VENDOR)) {
  const p = path.join(vdir, f);
  if (!fs.existsSync(p)) { r.error(`public/admin/vendor/ort/${f} is missing`, 'Restore it from the audited npm tarball / model zip (SECURITY_AUDIT.md).'); continue; }
  let b = fs.readFileSync(p); if (f.endsWith('.gz')) b = zlib.gunzipSync(b);
  const got = crypto.createHash('sha256').update(b).digest('hex');
  if (got !== want) r.error(`public/admin/vendor/ort/${f} is not the audited file (sha256 ${got.slice(0, 12)}…, expected ${want.slice(0, 12)}…)`, 'Put back the audited copy, or audit the new version in SECURITY_AUDIT.md first.');
  if (fs.statSync(p).size > 25 * 1048576) r.error(`public/admin/vendor/ort/${f} is over Cloudflare's 25 MiB per-file limit`);
  if (fs.existsSync(path.join(dist, 'admin/vendor/ort', f)) && !fs.readFileSync(path.join(dist, 'admin/vendor/ort', f)).equals(fs.readFileSync(p))) r.error(`dist/admin/vendor/ort/${f} differs from public/`, 'Rebuild with `npm run build`.');
}
for (const f of ['LICENSE-onnxruntime.txt', 'ThirdPartyNotices-onnxruntime.txt', 'LICENSE-Real-ESRGAN.txt']) if (!fs.existsSync(path.join(vdir, f))) r.error(`public/admin/vendor/ort/${f} is missing (licence notice required next to the vendored files)`);
const srw = fs.existsSync(path.join(root, 'public/admin/sr-worker.js')) ? fs.readFileSync(path.join(root, 'public/admin/sr-worker.js'), 'utf8') : '';
for (const [f, want] of Object.entries(VENDOR)) if (!f.endsWith('.mjs') && !srw.includes(want)) r.error(`public/admin/sr-worker.js does not pin the sha256 of ${f}`, 'Keep SHA in sr-worker.js in step with the audited files.');
if (/https?:\/\//.test(srw.replace(/\/\*[\s\S]*?\*\//g, ''))) r.error('public/admin/sr-worker.js loads something from another site', 'The AI files are self-hosted under /admin/vendor/ort/.');

if (!fs.existsSync(path.join(dist, '.well-known/security.txt'))) r.error('/.well-known/security.txt is missing');

const exp = fs.existsSync(path.join(dist, '.well-known/security.txt')) && fs.readFileSync(path.join(dist, '.well-known/security.txt'), 'utf8').match(/Expires: (\S+)/)?.[1];
if (exp && Date.parse(exp) < Date.now() + 30 * 86400000) r.error('security.txt expires within 30 days', 'Update the Expires date in public/.well-known/security.txt (max one year ahead).');

// External links must not leak window.opener
for (const f of walk(dist).filter((x) => x.endsWith('.html'))) {
  const html = fs.readFileSync(f, 'utf8');
  for (const m of html.matchAll(/<a [^>]*href="https?:\/\/[^"]+"[^>]*>/g)) {
    if (/target="_blank"/.test(m[0]) && !/rel="[^"]*noopener/.test(m[0])) r.error(`${path.relative(root, f)}: external link with target=_blank but no rel="noopener"`);
  }
}
// No secrets committed
const secretRx = /((?<![\w-])(ak|ck)_[A-Za-z0-9_-]{16,}|sk-ap[a-z]{2}[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|sk_live_[0-9a-zA-Z]{10,}|rk_live_[0-9a-zA-Z]{10,}|xkeysib-[0-9a-f]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC )?PRIVATE KEY-----|0x4AAAAAA[A-Za-z0-9_-]{10,}(?=.*secret))/;
for (const f of walk(path.join(root, 'src')).concat(walk(path.join(root, 'public')), walk(path.join(root, 'functions')))) {
  if (!/\.(json|md|ts|astro|mjs|js|txt|yml|yaml|toml)$/.test(f)) continue;
  if (secretRx.test(fs.readFileSync(f, 'utf8'))) r.error(`${path.relative(root, f)} seems to contain a secret key`, 'Remove it, rotate the key in that service, and store it as a Cloudflare secret instead.');
}
r.finish();
