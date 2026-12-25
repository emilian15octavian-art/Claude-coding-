#!/usr/bin/env node
// Memory canary: proves a session loaded the shared Git memory.
// usage: node scripts/memory/canary.mjs [--rotate]
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../../.claude/memory');
const f = path.join(dir, 'CANARY.md');
const need = ['OWNER.md', 'SESSIONS.md', 'CANARY.md'];
const missing = need.filter(n => !fs.existsSync(path.join(dir, n)));
if (missing.length) { console.error('CANARY FAIL: missing ' + missing.join(', ') + ' (git pull the brain repo)'); process.exit(2); }
let s = fs.readFileSync(f, 'utf8');
if (process.argv.includes('--rotate')) {
  const tok = 'CANARY-BD316-' + crypto.randomBytes(4).toString('hex').toUpperCase();
  s = s.replace(/Token: \*\*[^*]+\*\*/, `Token: **${tok}**`).replace(/Planted: .*/, `Planted: ${new Date().toISOString().slice(0,10)}`);
  fs.writeFileSync(f, s); console.log('rotated ->', tok); process.exit(0);
}
const m = s.match(/Token: \*\*([^*]+)\*\*/);
if (!m) { console.error('CANARY FAIL: no token line'); process.exit(2); }
const owner = fs.readFileSync(path.join(dir, 'OWNER.md'), 'utf8').match(/Name: \*\*(\w+)\*\*/);
if (process.argv.includes('--short')) { console.log(`CANARY OK ${m[1]} | call the owner DIP | economy: few steps, no waiting loops`); process.exit(0); } // sent with every message, so it stays tiny
console.log(`CANARY OK ${m[1]} | owner=${owner ? owner[1] : '?'} | sessions=${(fs.readFileSync(path.join(dir,'SESSIONS.md'),'utf8').match(/^\| session_/gm)||[]).length}`);
