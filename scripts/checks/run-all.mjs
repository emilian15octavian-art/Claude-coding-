/**
 * `npm run check`: runs every check, one after another. Writes reports/summary.md. Exit code 1 if anything failed.
 *   npm run check              all checks except Lighthouse (run this before every push)
 *   npm run check:deploy       THE GOLDEN RULE: Cloudflare runs this as its build command, so a failed check means
 *                              nothing is deployed and visitors keep the last working version. Skips the two
 *                              checks that need a browser (not available on Cloudflare's build machine).
 *   npm run check -- --lighthouse   also run Lighthouse CI
 *   npm run check -- --skip-build   reuse the existing dist/ folder
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { reportDir, root } from './lib.mjs';

const args = process.argv.slice(2);
const deploy = args.includes('--deploy');
if (deploy) process.env.DEPLOY_GATE = '1';
const steps = [
  ...(args.includes('--skip-build') ? [] : [['build', 'Build (zero errors, zero warnings)']]),
  ['content', 'Content files'],
  ['i18n', 'Translations'],
  ['spelling', 'Spelling'],
  ['photos', 'Duplicate photos'],
  ['qr', 'QR codes (scan + print sizes)'],
  ['rules', 'Platform rules'],
  ['lint', 'Code scan'],
  ['worker', 'Live features (simulated)'],
  ['clipper', 'Clipper tool'],
  ['fuzz', 'Fuzz (random inputs)'],
  ['html', 'HTML validation'],
  ['links', 'Internal links'],
  ['jsonld', 'Structured data'],
  ['search-rules', 'Google Search rules'],
  ['hreflang', 'hreflang'],
  ['security', 'Security'],
  ...(deploy ? [] : [['a11y', 'Accessibility'], ['interactive', 'Interactive parts'], ['buttons', 'Buttons (every one pressed)'], ['admin', 'Admin page (real browser)'], ['experience', 'Experience (devices, film, reachable pages)'], ['music', 'Music playlist (real browser)'], ['dom', 'Mr. D.O.M. chat (real browser)'], ['play', 'Games (real browser)'], ['palace', 'The Palace game (real browser)'], ['runtime', 'Worker in Cloudflare’s engine']]),
  ...(args.includes('--lighthouse') ? [['lighthouse', 'Lighthouse']] : []),
];
const results = [];
for (const [name, title] of steps) {
  console.log(`\n━━━ ${title} ━━━`);
  const p = name === 'lighthouse'
    ? spawnSync('npx', ['lhci', 'autorun', '--config=./lighthouserc.cjs'], { stdio: 'inherit', cwd: root, shell: process.platform === 'win32' })
    : spawnSync(process.execPath, [path.join(root, 'scripts/checks', `${name}.mjs`)], { stdio: 'inherit', cwd: root, env: process.env });
  results.push({ name, title, ok: p.status === 0 });
  if (name === 'build' && p.status !== 0) { console.log('\nBuild failed: skipping the other checks.'); break; }
}
const failed = results.filter((r) => !r.ok);
const body = [
  `# Site check: ${failed.length ? `${failed.length} check(s) failed` : 'everything passed'}`,
  '',
  ...results.map((r) => `- ${r.ok ? '✅' : '❌'} ${r.title}`),
  '',
  ...results.filter((r) => r.name !== 'lighthouse').map((r) => (fs.existsSync(path.join(reportDir, `${r.name}.md`)) ? fs.readFileSync(path.join(reportDir, `${r.name}.md`), 'utf8') : '')),
].join('\n');
fs.writeFileSync(path.join(reportDir, 'summary.md'), body);
console.log(`\n${failed.length ? '❌' : '✅'} ${results.length - failed.length}/${results.length} checks passed. Full report: reports/summary.md`);
if (deploy && failed.length) console.log('\n🛑 GOLDEN RULE: deploy blocked. The live site keeps the last working version until this is fixed.');
process.exit(failed.length ? 1 : 0);
