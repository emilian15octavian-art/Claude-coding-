// Check 4: HTML validation of every built page.
import { HtmlValidate, FileSystemConfigLoader } from 'html-validate';
import fs from 'node:fs';
import path from 'node:path';
import { htmlFiles, langs, requireDist, result, root, dist } from './lib.mjs';

const r = result('html', 'HTML: every page is valid HTML');
requireDist(r);
const hv = new HtmlValidate(new FileSystemConfigLoader());
for (const f of htmlFiles()) {
  const report = await hv.validateFile(f);
  for (const res of report.results) for (const m of res.messages) {
    r.error(`${path.relative(root, f)}:${m.line}:${m.column} ${m.message} [${m.ruleId}]`, 'This comes from a component in src/components or src/views. Search for the element mentioned and fix the markup.');
  }
}
// Phone weight: every language's gallery stays under the 🚀 Optimiser bot's HTML budget (worker/bots.js BUDGETS.html,
// measured the same way: characters / 1024), so photos are added without the page creeping back over it
const { routes } = await import(path.join(root, 'src/i18n/routes.ts')).catch(() => ({}));
for (const l of langs) {
  const slug = routes?.gallery?.[l] ?? fs.readdirSync(path.join(dist, l)).find((d) => fs.existsSync(path.join(dist, l, d, 'index.html')) && fs.readFileSync(path.join(dist, l, d, 'index.html'), 'utf8').includes('data-lightbox'));
  const f = slug && path.join(dist, l, slug, 'index.html');
  if (!f || !fs.existsSync(f)) { r.error(`${l}: gallery page not found`, 'Check src/i18n/routes.ts (gallery) and src/views/Gallery.astro.'); continue; }
  const kb = fs.readFileSync(f, 'utf8').length / 1024;
  if (kb > 120) r.error(`${path.relative(root, f)} is ${kb.toFixed(1)} KB of HTML (phone budget 120 KB)`, 'Keep repeated markup out of src/views/Gallery.astro (one <img> per photo, no duplicated data attributes).');
}
r.finish();
