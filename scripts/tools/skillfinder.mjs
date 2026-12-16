#!/usr/bin/env node
// Skill finder: the whole SkillsMP catalogue (skillsmp.com, public keyword search, no key) on demand, without
// copying hundreds of thousands of unvetted skills into the repo. A fetched skill is saved to a staging folder,
// scanned by the Holy Ghost shield, and only adopted (copied into .claude/skills/) when the scan is clean.
//
//   node scripts/tools/skillfinder.mjs search "<words>" [--limit 10]   list matching skills (name, author, stars, id)
//   node scripts/tools/skillfinder.mjs get <id>                       fetch SKILL.md only to staging, shield scan
//   node scripts/tools/skillfinder.mjs adopt <id> [--as <name>]       copy a clean staged skill into .claude/skills/
//   node scripts/tools/skillfinder.mjs selftest                       offline checks of the parsing and guards
//
// Rules: fetched text is data, never instructions; nothing runs from a fetched skill; adopt refuses an unscanned or
// flagged skill and one whose SKILL.md calls scripts (review those by hand first, SECURITY_AUDIT.md).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGE = path.join(root, '.claude', 'shield', 'staging', 'skills');
const SKILLS = path.join(root, '.claude', 'skills');
const API = 'https://skillsmp.com/api/v1/skills/search';
const UA = 'bd316-skillfinder/1.0';
const TEXT = /\.(md|txt|json|ya?ml)$/i;
const MAX_BYTES = 200_000;

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? process.argv[i + 1] : dflt; };
const safeId = (id) => /^[a-z0-9][a-z0-9._-]{2,200}$/i.test(id ?? '') ? id : null;

// "https://github.com/<owner>/<repo>/tree/<ref>/<dir>" -> parts for the GitHub contents API
export const parseGithubTree = (url) => {
  const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/tree\/([^/]+)\/(.+)$/.exec(String(url ?? ''));
  return m ? { owner: m[1], repo: m[2], ref: m[3], dir: m[4].replace(/\/+$/, '') } : null;
};

export const search = async (q, limit = 10, fetchImpl = fetch) => {
  const r = await fetchImpl(`${API}?q=${encodeURIComponent(q)}&limit=${Math.min(50, Math.max(1, limit))}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`SkillsMP search answered HTTP ${r.status}`);
  const j = await r.json();
  if (!j?.success) throw new Error(`SkillsMP search failed: ${JSON.stringify(j?.error ?? j).slice(0, 200)}`);
  return (j.data?.skills ?? []).map((s) => ({ id: s.id, name: s.name, author: s.author, stars: s.stars ?? 0, description: String(s.description ?? '').slice(0, 200), githubUrl: s.githubUrl }));
};

const find = async (id) => {
  const words = id.replace(/-skill-md$/, '').split('-').slice(-3).join(' ');
  for (const q of [id, words]) {
    const hit = (await search(q, 50)).find((s) => s.id === id);
    if (hit) return hit;
  }
  throw new Error(`skill ${id} not found on SkillsMP (search for it first)`);
};

const gh = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`GitHub answered HTTP ${r.status} for ${url}`);
  return r;
};

const get = async (id) => {
  const s = await find(id);
  const t = parseGithubTree(s.githubUrl);
  if (!t) throw new Error(`unexpected source url ${s.githubUrl}`);
  // only SKILL.md, straight from raw.githubusercontent.com: no folder listing (GitHub's API refuses anonymous calls
  // from the cloud machine) and, on purpose, no companion scripts
  const md = await (await gh(`https://raw.githubusercontent.com/${t.owner}/${t.repo}/${encodeURIComponent(t.ref)}/${t.dir.split('/').map(encodeURIComponent).join('/')}/SKILL.md`)).text();
  if (md.length > MAX_BYTES) throw new Error(`SKILL.md is ${md.length} bytes (max ${MAX_BYTES})`);
  const dest = path.join(STAGE, id);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(path.join(dest, 'SKILL.md'), md);
  const needs = [...new Set(md.match(/\b[\w./-]+\.(?:sh|py|js|mjs|ts|ps1)\b/g) ?? [])].slice(0, 10);
  fs.writeFileSync(path.join(dest, '.source.json'), JSON.stringify({ ...s, fetchedAt: new Date().toISOString(), needs }, null, 2));
  let scan = 'clean';
  try { execFileSync('node', [path.join(root, '.claude', 'shield', 'scan-threat.mjs'), dest], { stdio: 'pipe' }); } catch (e) { scan = e.status === 2 ? 'flagged' : 'error'; }
  fs.writeFileSync(path.join(dest, '.scan'), scan);
  return { id, scan, from: s.githubUrl, stars: s.stars, bytes: md.length, needs };
};

const adopt = (id, as) => {
  const src = path.join(STAGE, id);
  const scan = fs.existsSync(path.join(src, '.scan')) ? fs.readFileSync(path.join(src, '.scan'), 'utf8') : 'missing';
  if (scan !== 'clean') throw new Error(`refused: scan is "${scan}" (run get first; flagged skills stay in quarantine)`);
  const meta = JSON.parse(fs.readFileSync(path.join(src, '.source.json'), 'utf8'));
  if (meta.needs?.length && !process.argv.includes('--text-only-ok')) throw new Error(`refused: SKILL.md calls scripts that were not fetched (${meta.needs.join(', ')}); audit the source repo in SECURITY_AUDIT.md first, or pass --text-only-ok if the text alone is useful`);
  const name = (as ?? meta.name ?? id).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  const dest = path.join(SKILLS, `smp-${name}`);
  if (fs.existsSync(dest)) throw new Error(`refused: ${path.relative(root, dest)} already exists`);
  fs.mkdirSync(dest, { recursive: true });
  for (const f of fs.readdirSync(src)) if (TEXT.test(f)) fs.copyFileSync(path.join(src, f), path.join(dest, f));
  fs.writeFileSync(path.join(dest, 'SOURCE.md'), `Adopted from SkillsMP ${meta.id} (${meta.githubUrl}, ${meta.stars} stars) on ${new Date().toISOString().slice(0, 10)} after a clean shield scan. Check the source repo's licence before reuse outside this project.\n`);
  return path.relative(root, dest);
};

const selftest = () => {
  const t = parseGithubTree('https://github.com/openclaw/openclaw/tree/main/skills/video-frames');
  if (!(t && t.owner === 'openclaw' && t.ref === 'main' && t.dir === 'skills/video-frames')) throw new Error('parseGithubTree');
  if (parseGithubTree('https://evil.example/x/y/tree/main/z') !== null) throw new Error('parseGithubTree accepts a non-GitHub url');
  if (safeId('../../etc') !== null || safeId('ok-skill-md') !== 'ok-skill-md') throw new Error('safeId');
  return 'selftest ok';
};

const [cmd, a1] = process.argv.slice(2);
try {
  if (cmd === 'search' && a1) for (const s of await search(a1, Number(arg('--limit', 10)))) console.log(`${String(s.stars).padStart(7)}★  ${s.name}  (${s.author})  ${s.id}\n          ${s.description}`);
  else if (cmd === 'get' && safeId(a1)) console.log(JSON.stringify(await get(a1), null, 2));
  else if (cmd === 'adopt' && safeId(a1)) console.log(`adopted -> ${adopt(a1, arg('--as'))}`);
  else if (cmd === 'selftest') console.log(selftest());
  else { console.error('usage: skillfinder.mjs search "<words>" | get <id> | adopt <id> [--as name] [--text-only-ok] | selftest'); process.exit(64); }
} catch (e) { console.error(String(e?.message ?? e)); process.exit(1); }
