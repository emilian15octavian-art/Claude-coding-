// Static bug scan (ESLint, open source) over the hand-written JavaScript: worker, admin page, tools and check scripts.
// Only real defects are errors: undefined names, unreachable code, duplicate keys, broken comparisons (eslint.config.mjs).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { result, root } from './lib.mjs';

const r = result('lint', 'Code scan: no undefined names, dead code or broken logic in the JavaScript');
const p = spawnSync(process.execPath, ['node_modules/eslint/bin/eslint.js', 'worker', 'public', 'scripts', '--format', 'json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let files = [];
try { files = JSON.parse(p.stdout || '[]'); } catch { r.error(`ESLint did not run: ${(p.stderr || p.stdout || '').slice(0, 300)}`, 'Run `npm install`, then `npx eslint worker public scripts`.'); }
let warnings = 0, scanned = 0;
for (const f of files) {
  scanned++;
  for (const m of f.messages) {
    const where = `${f.filePath.replace(root + '/', '')}:${m.line}:${m.column}`;
    if (m.severity === 2) r.error(`${where} ${m.message} [${m.ruleId}]`, 'Fix the code at that line.');
    else warnings++;
  }
}
// Elements a script adds never get an Astro component's scoped styles (24 Dec 2026: blank grey buttons in the chat).
for (const f of fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter((x) => x.endsWith('.astro'))) {
  const s = fs.readFileSync(path.join(root, 'src', f), 'utf8'), all = (re) => [...s.matchAll(re)].map((m) => m[1]).join(' ');
  const js = all(/<script(?![^>]*json)[^>]*>([\s\S]*?)<\/script>/g), css = all(/<style(?! is:global)[^>]*>([\s\S]*?)<\/style>/g);
  const made = new Set([...js.matchAll(/className\s*=\s*[`'"]([^`'"]+)/g)].flatMap((m) => m[1].match(/[a-z][\w-]*/g) ?? []));
  const scoped = css.replace(/:global\((?:[^()]|\([^()]*\))*\)/g, '');
  for (const c of made) { const re = `\\.${c}(?![\\w-])`; if (new RegExp(re).test(scoped) && !new RegExp(`:global\\([^)]*${re}`).test(css)) r.error(`src/${f}: the script adds ".${c}", but its style is scoped and never reaches it`, `Write :global(.${c}) in the <style>.`); }
}
r.note(`${scanned} files scanned, ${warnings} warning(s) (unused names).`);
r.finish();
