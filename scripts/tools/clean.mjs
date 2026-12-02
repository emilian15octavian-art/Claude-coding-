// `npm run clean`: removes build output and caches so the next build (and the Hive supervisor suite) starts from a
// clean state. Cross-platform (Node fs, no rm -rf): dist/, .astro/, node_modules/.cache/, reports/*.png.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const gone = [];
for (const d of ['dist', '.astro', path.join('node_modules', '.cache')]) {
  const p = path.join(root, d);
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); gone.push(`${d}/`); }
}
const reports = path.join(root, 'reports');
if (fs.existsSync(reports)) {
  for (const f of fs.readdirSync(reports)) if (f.toLowerCase().endsWith('.png')) { fs.rmSync(path.join(reports, f), { force: true }); gone.push(`reports/${f}`); }
}
console.log(gone.length ? `Removed: ${gone.join(', ')}` : 'Already clean.');
