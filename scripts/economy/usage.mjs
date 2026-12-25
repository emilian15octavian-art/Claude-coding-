#!/usr/bin/env node
// Fuel gauge: what this computer's Claude chats used, read from their own transcripts. No network, no AI tokens.
// usage: node scripts/economy/usage.mjs [days=3]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import readline from 'node:readline';
const days = Number(process.argv[2]) || 3, since = new Date(Date.now() - days * 864e5).toISOString(), root = path.join(os.homedir(), '.claude', 'projects');
const files = fs.existsSync(root) ? fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(root, f)).filter((f) => fs.statSync(f).mtime.toISOString() > since) : [];
const day = {}, seen = new Set(), n = (x) => `${(x / 1e6).toFixed(1)}M`;
for (const f of files) for await (const l of readline.createInterface({ input: fs.createReadStream(f) })) {
  if (!l.includes('"usage"')) continue;
  let d; try { d = JSON.parse(l); } catch { continue; }
  const u = d.message?.usage; if (d.type !== 'assistant' || !u || !(d.timestamp > since) || seen.has(d.message.id)) continue; seen.add(d.message.id);
  const c = (day[d.timestamp.slice(0, 10)] ??= { steps: 0, read: 0, write: 0, out: 0, cold: 0 }), r = u.cache_read_input_tokens || 0, w = u.cache_creation_input_tokens || 0;
  if (!(r + w)) continue; c.steps++; c.read += r; c.write += w; c.out += u.output_tokens || 0; if (w > 100000 && r < w) c.cold++;
}
for (const [k, c] of Object.entries(day).sort()) if (c.steps) console.log(`${k}: ${c.steps} steps, ${Math.round((c.read + c.write) / c.steps / 1000)}k tokens carried per step, re-read ${n(c.read)}, new ${n(c.write)}, written ${n(c.out)}, cold wake-ups ${c.cold}`);
if (!Object.keys(day).length) console.log('No chats found for these days.');
