// Run the hive's viral exam (worker/viral.js) on the live studio queue, read-only, so a caption is fixed before the
// Courier holds it at the shift. Usage: node scripts/tools/studio-exam.mjs [from-date]   (default: now)
// Lesson 9 Dec 2026: all 7 launch reels would have been held (opening lines over 14 words).
import { examAndFix } from '../../worker/viral.js';

// Node's fetch ignores HTTPS_PROXY (cloud sessions, where the proxy adds the admin key): route it through the proxy
if (process.env.HTTPS_PROXY || process.env.https_proxy) {
  try { const { EnvHttpProxyAgent, setGlobalDispatcher } = await import('undici'); setGlobalDispatcher(new EnvHttpProxyAgent()); } catch (e) { console.error(`studio-exam: proxy dispatcher unavailable (${e.message})`); }
}
const LIVE = process.env.LIVE || 'https://claude-coding.bleedingdebts316.workers.dev';
const from = process.argv[2] || new Date().toISOString();
const res = await fetch(`${LIVE}/api/fans/admin/studio`, { headers: { 'user-agent': 'bd316-admin/1.0' } });
if (!res.ok) { console.error(`studio: HTTP ${res.status}`); process.exit(2); }
const { list } = await res.json();
let bad = 0;
for (const x of list.filter((i) => i.when >= from && ['queued', 'held', 'proposed', 'waiting'].includes(i.status))) {
  const it = structuredClone(x);
  const r = examAndFix(it);
  if (!r.passed) bad++;
  console.log(`${r.passed ? 'ok  ' : 'HOLD'} ${x.id} ${x.when.slice(0, 16)} viral ${it.exam?.viral ?? '-'}${r.issues.length ? `\n     ${r.issues.join('\n     ')}` : ''}`);
}
process.exit(bad ? 1 : 0);
