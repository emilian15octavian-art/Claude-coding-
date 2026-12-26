#!/usr/bin/env node
// Bridge from the site repo to DIP's shared brain (public GitHub repo): its skills and its tested tools.
//   node .claude/tools/brain.mjs list             skill names and what they are for
//   node .claude/tools/brain.mjs find <words>     only the ones that match every word
//   node .claude/tools/brain.mjs get <skill>      where to read it (path of SKILL.md)
//   node .claude/tools/brain.mjs tool <id>        installs one tool from the toolbelt and tests it
//   node .claude/tools/brain.mjs tools            the tool list with today's state
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REPO = 'https://github.com/emilian15octavian-art/claude-coding-';
const here = ['/workspace/claude-coding-', join(homedir(), '.cache/bd316-brain')];
const git = (...a) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'inherit'], timeout: 90000 });
let dir = here.find((d) => existsSync(join(d, '.claude/skills')));
if (!dir) { dir = here[1]; git('clone', '-q', '--depth', '1', REPO, dir); }
else if (dir === here[1]) { try { git('-C', dir, 'pull', '-q', '--ff-only'); } catch { console.error('brain: offline, using the last copy'); } }

const [cmd = 'list', ...rest] = process.argv.slice(2);
const root = join(dir, '.claude/skills');
const skills = () => readdirSync(root).filter((s) => existsSync(join(root, s, 'SKILL.md'))).map((s) => {
  const about = readFileSync(join(root, s, 'SKILL.md'), 'utf8').match(/^description:\s*[>|]?-?\s*(.+)$/m)?.[1] ?? '';
  return { s, about: about.replace(/^["']|["']$/g, '') };
});
const show = (l) => l.forEach(({ s, about }) => console.log(`${s}: ${about.slice(0, 150)}`));
const known = (name) => skills().some(({ s }) => s === name);

if (cmd === 'list') show(skills());
else if (cmd === 'find') show(skills().filter(({ s, about }) => rest.every((w) => `${s} ${about}`.toLowerCase().includes(w.toLowerCase()))));
else if (cmd === 'get' && known(rest[0])) console.log(join(root, rest[0], 'SKILL.md'));
else if (cmd === 'tools') console.log(readFileSync(join(dir, 'docs/TOOLBELT.md'), 'utf8'));
else if (cmd === 'tool' && /^[a-z0-9-]+$/.test(rest[0] ?? '')) execFileSync('node', [join(dir, 'scripts/toolbelt/check.mjs'), '--install', '--only', rest[0]], { stdio: 'inherit' });
else { console.error('Unknown command or skill. Try: list, find <words>, get <skill>, tools, tool <id>'); process.exit(1); }
