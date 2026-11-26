#!/usr/bin/env node
// 🛡️ PreToolUse guard (Bash, Read, Edit, Write): blocks
//  1. reading, printing or committing .env files (.env.example is fine)
//  2. writing a private key in WIF form (the format of Hive active/owner keys and similar) into any file
//  3. installing a package that is not listed in SECURITY_AUDIT.md (npm/pnpm/yarn/bun add|install, pip install, uv pip|tool
//     install, uvx <pkg>, npx <pkg> not in package.json, xargs installs)
// Blocks with exit code 2 + a reason on stderr (Claude sees the reason and adjusts). Anything else passes.
import fs from 'node:fs';
import path from 'node:path';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
const tool = input.tool_name || '';
const ti = input.tool_input || {};
const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const block = (why) => { process.stderr.write(`Blocked by .claude/hooks/guard.mjs: ${why}\n`); process.exit(2); };

const isEnvFile = (p) => /(^|[\/\s'"=])\.env(\.(?!example\b)[\w.-]+)?($|[\s'"\/;|&)])/.test(p);
const WIF = /\b5[HJK][1-9A-HJ-NP-Za-km-z]{49}\b/;

if (tool === 'Read' && isEnvFile(` ${ti.file_path || ''} `)) block('reading a .env file (secrets stay out of the chat). Use .env.example for the names.');
if ((tool === 'Write' || tool === 'Edit')) {
  const f = String(ti.file_path || '');
  const text = `${ti.content || ''}${ti.new_string || ''}`;
  if (WIF.test(text)) block('this looks like a private key (WIF format, e.g. a Hive active/owner key). Keys never go into files written by Claude.');
  if (isEnvFile(` ${f} `) && !/\.env\.example$/.test(f)) block('writing a .env file. Put names in .env.example; the person fills in values themselves.');
}
if (tool === 'Bash') {
  const cmd = String(ti.command || '');
  // a .env FILE path (start, space, slash, quote or = before it; end, space, quote or a shell separator after it), so
  // `process.env.X` inside a script or heredoc is not mistaken for one
  const envPath = /(^|[\s/'"=])\.env(\.(?!example\b)[\w-]+)?(?=$|[\s'"|;&)<>])/m;
  if (/\b(cat|less|more|head|tail|bat|strings|xxd|od|nl|grep|rg|awk|sed|cp|scp|base64|source)\b/.test(cmd) && envPath.test(cmd.replace(/<<'?(\w+)'?[\s\S]*?\n\1\b/g, ''))) block('reading or copying a .env file. Secrets stay out of the chat.');
  if (/\bgit\s+add\b[^|;&]*(\s|\/)\.env(?!\.example)\b/.test(cmd)) block('committing a .env file.');
  if (WIF.test(cmd)) block('this command contains what looks like a private key (WIF format).');
  // package installs must be in SECURITY_AUDIT.md
  const audit = (() => { try { return fs.readFileSync(path.join(root, 'SECURITY_AUDIT.md'), 'utf8').toLowerCase(); } catch { return ''; } })();
  const approved = audit.split('## rejected')[0];
  const pkgs = [];
  // Installers are matched ANYWHERE in the command (env/time/sudo -H/bash -c/backticks/$()/paths like .venv/bin/pip),
  // as the pre-26-Nov guard did. The only thing ignored is the body of a heredoc whose consumer is not a shell or an
  // interpreter (e.g. `python3 - <<EOF` that just writes notes is NOT ignored: python runs it; `cat > f <<EOF` is).
  // Here-strings (<<<) are never treated as heredocs. (Omega audit 26 Nov 2026: the start-of-command rule let installs
  // slip through.)
  const RUNNERS = /\b(bash|sh|zsh|dash|ksh|fish|python3?(\.\d+)?|node|deno|bun|tsx|npx|perl|ruby|php|lua|tclsh|xargs|sudo|env|ssh|eval|source)\b/;
  // line continuations are joined first; the heredoc check looks at the whole delimiter line (`cat <<EOF | bash` runs it)
  const joined = cmd.replace(/\\\r?\n\s*/g, ' ');
  const code = joined.replace(/^([^\n]*?)(?<!<)<<(?!<)-?\s*['"]?(\w+)['"]?([^\n]*)\n([\s\S]*?)\n\s*\2\b/gm, (all, head, _d, tail) => (RUNNERS.test(`${head} ${tail}`) ? all : `${head} ${tail}`));
  // argument capture keeps quotes ("pkg>=1" is the usual pip form); quotes are stripped per token below
  const ARGS = '([^|;&\\n`)]*)';
  // if the installer stands inside an open quote ("pip install" as a grep pattern, bash -c 'pip install x'), its
  // arguments end at that closing quote; otherwise quotes inside the arguments are kept and stripped per token
  const openQuote = (before) => { let q = null; for (const ch of before.slice(before.lastIndexOf('\n') + 1)) { if (q) { if (ch === q) q = null; } else if (ch === '"' || ch === "'") q = ch; } return q; };
  // a quoted install inside a search/print command's argument is text (grep "pip install" README.md), not a command
  const TEXTCMD = /^\s*(?:\w+=\S*\s+)*(?:grep|egrep|fgrep|rg|ag|ack|git\s+(?:grep|log|commit)|echo|printf)\b/;
  const grab = (re) => { for (const m of code.matchAll(re)) { let a = m[1]; const before = code.slice(0, m.index + (m[0].length - a.length)); const q = openQuote(before); if (q) { if (TEXTCMD.test(before.slice(before.lastIndexOf('\n') + 1))) continue; a = a.split(q)[0]; } pkgs.push(...a.trim().split(/\s+/)); } };
  const NPM_VERBS = '(?:install|instal|insta|inst|ins|in|i|isntall|isntal|isnta|isnt|add)';
  grab(new RegExp(String.raw`\b(?:npm|pnpm|yarn|bun)\s+(?:global\s+)?${NPM_VERBS}\b${ARGS}`, 'g'));
  grab(new RegExp(String.raw`(?:^|[^\w.-]|-m\s*)(?:\S*\/)?pip(?:3(?:\.\d+)?)?\s+install\b${ARGS}`, 'g'));
  grab(new RegExp(String.raw`\buv\s+(?:(?:pip|tool)\s+install|add)\b${ARGS}`, 'g'));
  grab(new RegExp(String.raw`\bpipx\s+(?:install|run|inject)\b${ARGS}`, 'g'));
  for (const m of code.matchAll(/--with(?:-editable)?[ =]([^\s|;&`)]+)/g)) pkgs.push(m[1]); // uv run --with x, uvx --with x
  // package runners: npx / npm exec / pnpm dlx / yarn dlx / bunx / uvx; a package.json dependency is fine
  const deps = (() => { try { const j = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); return new Set(Object.keys({ ...j.dependencies, ...j.devDependencies })); } catch { return new Set(); } })();
  const unq = (t) => String(t).replace(/^['"]+|['"]+$/g, '');
  const lock = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages ?? {}; } catch { return {}; } })();
  const base = (t) => unq(t).replace(/^(@[^/]+\/[^@]+|[^@=<>~!]+).*$/, '$1');
  for (const m of code.matchAll(/\b(npx|pnpx|npm\s+(?:exec|x)|pnpm\s+dlx|yarn\s+dlx|bunx|uvx)\s+((?:--?[\w-]+(?:=[^\s|;&`)]+)?\s+)*)([^\s-][^\s|;&`)]*)?/g)) {
    const flagged = [...m[2].matchAll(/--(?:package|from|with)=([^\s|;&`)]+)/g)].map((x) => x[1]); // the =value form; the space form leaves the package as the next word
    const named = flagged.length ? flagged : (m[3] ? [m[3]] : []);
    for (const t of named) {
      const v = unq(t), b = base(v), ver = /^@?[^@]+@(.+)$/.exec(v)?.[1];
      if (m[1] === 'uvx' || !deps.has(b)) { pkgs.push(t); continue; }
      // a dependency runs unversioned, or only at the exact version in package-lock.json (no eslint@<anything>)
      if (ver && ver !== lock[`node_modules/${b}`]?.version) block(`running ${v}: only the locked version of ${b} (${lock[`node_modules/${b}`]?.version ?? 'none'}) may run. Update package.json/package-lock.json through a normal audited install instead.`);
    }
  }
  // packages fed in from stdin or a variable cannot be checked: block them
  if (/\bxargs\b[^|;&\n]*\b(?:pip3?|npm|pnpm|yarn|uv)\b[^|;&\n]*\binstall\b/.test(code)) block('installing packages through xargs: the package names cannot be checked against SECURITY_AUDIT.md. Install each audited package by name.');
  const inRepo = (p) => (p.startsWith('/') ? path.resolve(p).startsWith(path.resolve(root) + path.sep) : !path.normalize(p).startsWith('..'));
  const names = pkgs.map((p) => String(p).replace(/^['"]+|['"]+$/g, '')).filter((p) => p && !p.startsWith('-') && !(/^[.\/~]/.test(p) && inRepo(p)) && !/^-r$/.test(p) && !/\.(txt|toml|cfg)$/.test(p))
    .map((p) => p.toLowerCase().replace(/^['"]+|['"]+$/g, '').replace(/[),.;:]+$/, '').replace(/^(@[^/]+\/[^@]+|[^@=<>~!\[]+).*$/, '$1')).filter((n) => n && n !== '\\');
  const tokens = new Set();
  for (const line of approved.split('\n')) {
    if (line.startsWith('|') && !/^\|\s*(name|---)/.test(line)) for (const w of line.split('|')[1].split(/[\s,()]+/)) if (/^[@a-z0-9][a-z0-9._\/-]+$/.test(w)) tokens.add(w);
    for (const b of line.matchAll(/`([^`\s]+)`/g)) tokens.add(b[1].replace(/[=@<>].*$/, '').replace(/^(@[^/]+\/[^@]+)@.*$/, '$1'));
  }
  try { for (const k of Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages ?? {})) if (k) tokens.add(k.replace(/^.*node_modules\//, '')); } catch { /* no lockfile */ }
  const missing = names.filter((n) => !tokens.has(n));
  if (missing.length) block(`installing ${missing.join(', ')}: not approved in SECURITY_AUDIT.md. Check it first (owner, stars, last commit, license, advisories), add a row, then install.`);
}
process.exit(0);
