// Builds www/index.html from src/: inlines src/css/*.css and src/js/*.js (in file-name order),
// embeds src/workers/*.js as strings (WORKER_SRC.<name>), and minifies with esbuild unless --dev.
// Output stays one offline HTML file; sampled sounds live in www/sounds/ (copied by scripts/copy-sounds.mjs).
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv.includes('--dev');
const src = (...p) => join(root, 'src', ...p);
const list = (dir, ext) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })) : []);

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
let css = list(src('css'), '.css').map((f) => readFileSync(src('css', f), 'utf8')).join('\n');
const workers = {};
for (const f of list(src('workers'), '.js')) {
  let code = readFileSync(src('workers', f), 'utf8').replace(/\/\*@INCLUDE:([\w./-]+)\*\//g, (_, p) => readFileSync(src(p), 'utf8'));
  if (!dev) code = transformSync(code, { minify: true, target: 'es2020' }).code;
  workers[f.replace(/\.js$/, '')] = code;
}
let js = '"use strict";\n' +
  'const APP_VERSION = ' + JSON.stringify(pkg.version) + ';\n' +
  'const WORKER_SRC = ' + JSON.stringify(workers) + ';\n' +
  list(src('js'), '.js').map((f) => '/* ---- ' + f + ' ---- */\n' + readFileSync(src('js', f), 'utf8')).join('\n');

if (!dev) {
  css = transformSync(css, { loader: 'css', minify: true }).code;
  // Keep top-level names (tests and the DOM handlers rely on globals); only whitespace + syntax minification.
  js = transformSync(js, { minifyWhitespace: true, minifySyntax: true, target: 'es2020' }).code;
}
const html = readFileSync(src('index.html'), 'utf8');
if (!html.includes('/*@CSS*/') || !html.includes('/*@JS*/')) throw new Error('src/index.html lost its /*@CSS*/ or /*@JS*/ marker');
const out = html.replace('/*@CSS*/', () => css).replace('/*@JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
writeFileSync(join(root, 'www', 'index.html'), out);
console.log('www/index.html', (out.length / 1024).toFixed(1) + ' KB', dev ? '(dev)' : '(minified)', '· workers:', Object.keys(workers).join(', ') || 'none');
