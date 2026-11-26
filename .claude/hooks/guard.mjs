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
  const RUNNERS = /\b(bash|sh|zsh|dash|ksh|python3?(\.\d+)?|node|deno|bun|xargs|sudo|env|ssh|eval|source)\b/;
  const code = cmd.replace(/^([^\n]*?)(?<!<)<<(?!<)-?\s*['"]?(\w+)['"]?[^\n]*\n([\s\S]*?)\n\s*\2\b/gm, (all, head) => (RUNNERS.test(head) ? all : head));
  const grab = (re) => { for (const m of code.matchAll(re)) pkgs.push(...m[1].trim().split(/\s+/)); };
  grab(/\b(?:npm|pnpm|yarn|bun)\s+(?:install|i|add)\b([^|;&\n`)'"]*)/g);
  grab(/(?:^|[^\w.-])(?:\S*\/)?pip(?:3(?:\.\d+)?)?\s+install\b([^|;&\n`)'"]*)/g);
  grab(/\buv\s+(?:pip|tool)\s+install\b([^|;&\n`)'"]*)/g);
  for (const m of code.matchAll(/\buvx\s+((?:--?[\w-]+(?:[ =]\S+)?\s+)*)([^\s-][^\s|;&`)'"]*)/g)) pkgs.push(m[2]);
  // npx runs a package; one already in package.json (eslint, astro, wrangler…) is fine
  const deps = (() => { try { const j = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); return new Set(Object.keys({ ...j.dependencies, ...j.devDependencies })); } catch { return new Set(); } })();
  for (const m of code.matchAll(/\bnpx\s+((?:--?[\w-]+\s+)*)([^\s-][^\s|;&`)'"]*)/g)) { const n = m[2].replace(/^(@[^/]+\/[^@]+|[^@]+).*$/, '$1'); if (!deps.has(n)) pkgs.push(m[2]); }
  // packages fed in from stdin or a variable cannot be checked: block them
  if (/\bxargs\b[^|;&\n]*\b(?:pip3?|npm|pnpm|yarn|uv)\b[^|;&\n]*\binstall\b/.test(code)) block('installing packages through xargs: the package names cannot be checked against SECURITY_AUDIT.md. Install each audited package by name.');
  const names = pkgs.filter((p) => p && !p.startsWith('-') && !/^[.\/]/.test(p) && !/^-r$/.test(p) && !/\.(txt|toml|cfg)$/.test(p))
    .map((p) => p.toLowerCase().replace(/[),.;:]+$/, '').replace(/^(@[^/]+\/[^@]+|[^@=<>~!\[]+).*$/, '$1'));
  const tokens = new Set(approved.match(/[@a-z0-9][a-z0-9._\/-]*/g) || []);
  const missing = names.filter((n) => !tokens.has(n));
  if (missing.length) block(`installing ${missing.join(', ')}: not approved in SECURITY_AUDIT.md. Check it first (owner, stars, last commit, license, advisories), add a row, then install.`);
}
process.exit(0);
