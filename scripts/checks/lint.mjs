// Static bug scan (ESLint, open source) over the hand-written JavaScript: worker, admin page, tools and check scripts.
// Only real defects are errors: undefined names, unreachable code, duplicate keys, broken comparisons (eslint.config.mjs).
import { spawnSync } from 'node:child_process';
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
r.note(`${scanned} files scanned, ${warnings} warning(s) (unused names).`);
r.finish();
