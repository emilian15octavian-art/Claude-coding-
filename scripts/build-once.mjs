#!/usr/bin/env node
/**
 * Build step for `wrangler deploy` (wrangler.jsonc → build.command).
 * Cloudflare's build command (`npm run check:deploy`) already builds the site and checks it; wrangler then runs this
 * before uploading. Building a second time doubled the build (about 19 minutes each on Cloudflare's machine) and the
 * deploy timed out on 25 Nov 2026. So: if dist/ was built from this exact commit in the last 2 hours, reuse it.
 * Anything else (a manual `npx wrangler deploy`, another commit, no dist/, FORCE_BUILD=1) builds as before.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const head = (() => {
  if (process.env.WORKERS_CI_COMMIT_SHA) return process.env.WORKERS_CI_COMMIT_SHA;
  try { return execSync('git rev-parse HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
})();
let v = null;
try { v = JSON.parse(fs.readFileSync(path.join(root, 'dist/version.json'), 'utf8')); } catch { v = null; }
const fresh = !!(v && head && v.commit === head.slice(0, 40) && Date.now() - Date.parse(v.built) < 2 * 36e5 && fs.existsSync(path.join(root, 'dist/_headers')));
if (fresh && process.env.FORCE_BUILD !== '1') {
  console.log(`✅ dist/ already built from ${head.slice(0, 7)} at ${v.built} by the checks: reusing it (no second build).`);
} else {
  console.log(fresh ? 'FORCE_BUILD=1: building again.' : 'Building the site (no fresh build of this commit found)…');
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}
