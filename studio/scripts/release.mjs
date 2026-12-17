#!/usr/bin/env node
// BD316 Studio release: one command from source to signed Android build.
//   node studio/scripts/release.mjs            tests + web bundle + signed APK + AAB + checksums
//   node studio/scripts/release.mjs --web      only (re)build android-app/www (used by `npm run apk`)
//   node studio/scripts/release.mjs --full     also run the e2e and phone-UI tests first
// Needs: Node 22, JDK 21, ANDROID_HOME (SDK platform 36), android-app/android/keystore.properties.
import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'android-app'), WWW = path.join(APP, 'www'), DROID = path.join(APP, 'android'), DIST = path.join(ROOT, 'dist');
const args = new Set(process.argv.slice(2));
const sh = (cmd, a, cwd = ROOT, env = {}) => {
  console.log(`$ ${cmd} ${a.join(' ')}`);
  const r = spawnSync(cmd, a, { cwd, stdio: 'inherit', env: { ...process.env, ...env }, shell: process.platform === 'win32' });
  if (r.status !== 0) { console.error(`✗ ${cmd} failed (${r.status})`); process.exit(1); }
};
const edit = async (file, re, to) => { const s = await readFile(file, 'utf8'); const n = s.replace(re, to); if (n === s && !re.test(s)) throw new Error(`release: pattern not found in ${file}`); await writeFile(file, n); };

const { version } = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const [maj, min, pat] = version.split('.').map(Number);
const versionCode = maj * 10000 + min * 100 + pat; // 1.0.0 -> 10000, 1.2.3 -> 10203 (always increasing)
console.log(`\nBD316 Studio ${version} (versionCode ${versionCode})\n`);

// 1) one version everywhere
await edit(path.join(ROOT, 'public/app.js'), /const APP_VERSION = '[^']*'/, `const APP_VERSION = '${version}'`);
await edit(path.join(ROOT, 'public/sw.js'), /const CACHE = 'bd316-studio-[^']*'/, `const CACHE = 'bd316-studio-${version}'`);
await edit(path.join(APP, 'package.json'), /"version": "[^"]*"/, `"version": "${version}"`);
await edit(path.join(ROOT, 'public/cut/main.js'), /const VERSION = '[^']*'/, `const VERSION = '${version}'`);

// 2) web bundle for the app: one minified ES module + minified CSS, brand fonts/logo, no service worker
async function buildWeb() {
  sh(process.execPath, [path.join(ROOT, 'scripts/build-web.mjs')]); // on-device editor -> public/build
  await rm(WWW, { recursive: true, force: true });
  await cp(path.join(ROOT, 'public'), WWW, { recursive: true });
  await mkdir(path.join(WWW, 'brand'), { recursive: true });
  for (const f of ['Nunito-Black.ttf', 'Nunito-ExtraBold.ttf', 'Nunito-Bold.ttf', 'logo-white.png']) await cp(path.join(ROOT, 'brand', f), path.join(WWW, 'brand', f));
  const esbuild = path.join(APP, 'node_modules', '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild');
  if (!existsSync(esbuild)) sh('npm', ['ci', '--no-audit', '--no-fund'], APP);
  sh(esbuild, [path.join(ROOT, 'public/app.js'), '--bundle', '--format=esm', '--minify', '--define:__APP_BUILD__=true', '--target=chrome90,safari15', `--outfile=${path.join(WWW, 'app.js')}`, '--allow-overwrite', '--log-level=warning']);
  sh(esbuild, [path.join(ROOT, 'public/styles.css'), '--minify', `--outfile=${path.join(WWW, 'styles.css')}`, '--allow-overwrite', '--log-level=warning']);
  for (const f of ['layers.js', 'lutgl.js', 'sw.js']) await rm(path.join(WWW, f), { force: true }); // bundled into app.js / not used in the app
  // editor sources are bundled into build/cut.js: ship only its stylesheet and template thumbnails
  for (const f of await readdir(path.join(WWW, 'cut'))) if (f.endsWith('.js')) await rm(path.join(WWW, 'cut', f));
  sh(esbuild, [path.join(ROOT, 'public/cut/app.css'), '--minify', `--outfile=${path.join(WWW, 'cut/app.css')}`, '--allow-overwrite', '--log-level=warning']);
  let kb = 0; for (const f of await readdir(WWW)) { const s = await stat(path.join(WWW, f)); if (s.isFile()) kb += s.size; }
  console.log(`✓ web bundle in android-app/www (${Math.round(kb / 1024)} KB without fonts)`);
}
await buildWeb();
if (args.has('--web')) process.exit(0);

// 3) tests
sh(process.execPath, ['--test', ...(await readdir(path.join(ROOT, 'test'))).filter((f) => f.endsWith('.test.mjs')).map((f) => `test/${f}`)]);
if (args.has('--full')) { sh(process.execPath, ['test/e2e.mjs']); sh(process.execPath, ['test/ui.mjs']); }

// 4) signed Android build
if (!process.env.ANDROID_HOME && !process.env.ANDROID_SDK_ROOT) { console.error('✗ set ANDROID_HOME to the Android SDK'); process.exit(1); }
if (!existsSync(path.join(DROID, 'keystore.properties'))) {
  console.error('✗ android-app/android/keystore.properties missing (storeFile, storePassword, keyAlias, keyPassword). See android-app/README.md.');
  process.exit(1);
}
sh('npx', ['cap', 'sync', 'android'], APP);
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
sh(gradlew, ['assembleRelease', 'bundleRelease', `-Pbd316VersionName=${version}`, `-Pbd316VersionCode=${versionCode}`, '--no-daemon', '-q'], DROID);

// 5) verify + collect artifacts
const apk = path.join(DROID, 'app/build/outputs/apk/release/app-release.apk');
const aab = path.join(DROID, 'app/build/outputs/bundle/release/app-release.aab');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
const bt = (await readdir(path.join(sdk, 'build-tools'))).sort().at(-1);
const apksigner = path.join(sdk, 'build-tools', bt, 'apksigner');
// Re-sign with v1 + v2 + v3: Gradle drops v1 for minSdk >= 24, and some phone
// installers/file managers then report "problem parsing the package".
const ks = Object.fromEntries((await readFile(path.join(DROID, 'keystore.properties'), 'utf8')).split(/\r?\n/)
  .filter((l) => l.includes('=') && !l.trim().startsWith('#')).map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const ksFile = path.resolve(DROID, ks.storeFile);
const signed = apk.replace(/\.apk$/, '-v123.apk');
sh(apksigner, ['sign', '--min-sdk-version', '21', '--ks', ksFile, '--ks-key-alias', ks.keyAlias,
  '--ks-pass', 'env:BD316_KS_PASS', '--key-pass', 'env:BD316_KEY_PASS',
  '--v1-signing-enabled', 'true', '--v2-signing-enabled', 'true', '--v3-signing-enabled', 'true', '--v4-signing-enabled', 'false',
  '--out', signed, apk], ROOT, { BD316_KS_PASS: ks.storePassword, BD316_KEY_PASS: ks.keyPassword || ks.storePassword });
await cp(signed, apk);
sh(apksigner, ['verify', '--min-sdk-version', '21', '--print-certs', apk]);
await mkdir(DIST, { recursive: true });
const out = { apk: path.join(DIST, `bd316-studio-v${version}.apk`), aab: path.join(DIST, `bd316-studio-v${version}.aab`) };
await cp(apk, out.apk); await cp(aab, out.aab);
const sums = [];
for (const f of Object.values(out)) sums.push(`${createHash('sha256').update(await readFile(f)).digest('hex')}  ${path.basename(f)}`);
await writeFile(path.join(DIST, `SHA256SUMS-v${version}.txt`), sums.join('\n') + '\n');
console.log(`\n✓ release ${version}\n  ${out.apk}\n  ${out.aab}\n${sums.map((s) => `  ${s}`).join('\n')}`);
