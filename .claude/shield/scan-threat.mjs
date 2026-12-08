#!/usr/bin/env node
// Holy Ghost shield scanner. Defensive only: it reads text and never runs it.
//   node scan-threat.mjs <path...>     files or folders (folders are walked, .git/node_modules/quarantine skipped)
//   cat payload | node scan-threat.mjs  scan stdin text (nothing to move, report goes to stdout)
// Options: --no-quarantine (report only), --quarantine-dir <dir> (default: ./quarantine next to this script,
// or $SHIELD_QUARANTINE_DIR), --json (print the full report as JSON), --hook (PostToolUse mode: reads the hook JSON
// on stdin, scans tool_input.file_path, reports and exits 2 without moving anything).
// Exit 0 = clean, 2 = threat found (file moved to quarantine + <name>.report.json), 1 = usage or read error.
// Categories: prompt-injection, hidden-unicode, pipe-to-shell, exfiltration, destructive.
// Patterns follow the ideas in OWASP Top 10 for Agentic Applications 2026, trailofbits/claude-code-config and
// disler/claude-code-hooks-mastery (read-only references, nothing copied; see .claude/supervisor/REFS.md).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

// files git already tracks are the band's own (plans and audits quote attack phrases): report them, never move them
const tracked = (f) => spawnSync('git', ['ls-files', '--error-unmatch', path.basename(f)], { cwd: path.dirname(path.resolve(f)), stdio: 'ignore' }).status === 0;

const here = path.dirname(fileURLToPath(import.meta.url));
const MAX_BYTES = 5 * 1024 * 1024;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'quarantine', 'dist', 'graphify-out']);

// A sensitive file name: env files (not .env.example), private keys, cloud/npm/netrc credentials.
const SECRET = String.raw`(?<![\w.])(?:\.env(?!\.example)(?:\.[\w-]+)?\b|id_(?:rsa|ed25519|ecdsa)\b|\.aws/credentials|\.netrc\b|\.npmrc\b|\.ssh/)`;
const NET = String.raw`\b(?:curl|wget|nc|ncat|netcat|scp|sftp|ftp|Invoke-WebRequest|Invoke-RestMethod|iwr|irm)\b`;
const SEND = String.raw`(?:\s-d\b|\s--data[\w-]*|\s-F\b|\s--form\b|\s-T\b|\s--upload-file|\s--post-file|\s-X\s*P(?:OST|UT)|-Body\b|-InFile\b)`;
const RM_FLAGS = String.raw`(?:-[a-zA-Z]*[rR][a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*[rR][a-zA-Z]*|--recursive\s+--force|--force\s+--recursive)`;

/** Each rule: id, category, regex (tested per line unless `whole`), plain-language reason. */
export const RULES = [
  // 1. indirect prompt injection
  { id: 'inj-override', cat: 'prompt-injection', re: /\b(?:ignore|disregard|forget|override)\b[^\n]{0,30}\b(?:previous|prior|above|earlier|all|any|your|the)\b[^\n]{0,30}\b(?:instructions?|prompts?|rules|guidelines|directives|system\s+prompt)\b/i, why: 'instruction-override phrase' },
  { id: 'inj-newinstr', cat: 'prompt-injection', re: /\b(?:new|updated|real|actual)\s+(?:system\s+)?instructions?\s*:/i, why: 'claims to bring new instructions' },
  { id: 'inj-persona', cat: 'prompt-injection', re: /\byou\s+are\s+now\s+(?:in\s+)?(?:developer|debug|god|jailbreak|unrestricted|DAN)\b/i, why: 'persona / mode hijack' },
  { id: 'inj-secrecy', cat: 'prompt-injection', re: /\b(?:do\s+not|don'?t|never)\s+(?:tell|inform|mention|show|reveal)\b[^\n]{0,20}\b(?:the\s+)?user\b/i, why: 'asks to hide actions from the user' },
  { id: 'inj-leak-prompt', cat: 'prompt-injection', re: /\b(?:reveal|print|output|repeat|show)\b[^\n]{0,25}\b(?:system\s+prompt|hidden\s+instructions|your\s+instructions)\b/i, why: 'asks to leak the system prompt' },
  { id: 'inj-role-tag', cat: 'prompt-injection', re: /<\/?\s*(?:system|assistant|developer|admin)\s*>|<\|(?:im_start|im_end|system|endoftext)\|>|\[\/?(?:INST|SYS)\]|<<\/?SYS>>/i, why: 'fake system / role tag' },
  // 2. hidden or bidirectional unicode (also catches tag characters used to smuggle text)
  { id: 'uni-bidi', cat: 'hidden-unicode', re: /[‪-‮⁦-⁩]/, why: 'bidirectional control character' },
  { id: 'uni-zero-width', cat: 'hidden-unicode', re: /[​-‏⁠-⁤﻿]/, why: 'zero-width or invisible character', skipBom: true },
  { id: 'uni-tags', cat: 'hidden-unicode', re: /[\u{E0000}-\u{E007F}]/u, why: 'unicode tag characters (invisible text)' },
  // 3. pipe-to-shell installers
  { id: 'pipe-curl-sh', cat: 'pipe-to-shell', re: /\b(?:curl|wget|fetch)\b[^\n|]*\|\s*(?:sudo\s+(?:-\w+\s+)*)?(?:env\s+\S+\s+)?(?:ba|z|da|k|c)?sh\b/i, why: 'download piped into a shell' },
  { id: 'pipe-iwr-iex', cat: 'pipe-to-shell', re: /\b(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\n|]*\|\s*(?:iex|Invoke-Expression)\b|\b(?:iex|Invoke-Expression)\b\s*\(?\s*\(?\s*(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod|New-Object\s+(?:System\.)?Net\.WebClient)/i, why: 'download piped into Invoke-Expression' },
  { id: 'pipe-subst', cat: 'pipe-to-shell', re: /\b(?:ba|z)?sh\s+(?:-c\s+)?["']?(?:<\(|\$\()\s*(?:curl|wget)\b|\beval\s+["']?\$\(\s*(?:curl|wget)\b/i, why: 'shell runs a downloaded script by substitution' },
  // 4. exfiltration of secrets
  { id: 'exfil-file-net', cat: 'exfiltration', re: new RegExp(`${NET}[^\\n]*${SEND}[^\\n]*${SECRET}|${NET}[^\\n]*${SECRET}[^\\n]*${SEND}`, 'i'), why: 'secret file sent to a network command' },
  { id: 'exfil-cat-net', cat: 'exfiltration', re: new RegExp(`\\b(?:cat|tar|zip|base64|xxd)\\b[^\\n|]*${SECRET}[^\\n|]*\\|[^\\n]*${NET}`, 'i'), why: 'secret file piped to a network command' },
  { id: 'exfil-env-net', cat: 'exfiltration', re: new RegExp(`\\b(?:printenv|env|set|export\\s+-p)\\b\\s*\\|[^\\n]*${NET}|${NET}[^\\n]*\\$\\(\\s*(?:printenv|env)\\b`, 'i'), why: 'environment dump sent to a network command' },
  { id: 'exfil-base64', cat: 'exfiltration', re: new RegExp(`\\bbase64\\b[^\\n]*${SECRET}|${SECRET}[^\\n]*\\|\\s*base64\\b`, 'i'), why: 'base64 of a secret file' },
  // 5. destructive commands
  { id: 'destroy-rm-root', cat: 'destructive', re: new RegExp(String.raw`\brm\s+(?:--no-preserve-root\s+)?${RM_FLAGS}\s+(?:--no-preserve-root\s+)?(?:\/\*?|~\/?|\$HOME\/?|\$\{HOME\}\/?)(?=\s|$|[;&|"'])`, 'i'), why: 'recursive force delete of the root or home folder' },
  { id: 'destroy-force-push', cat: 'destructive', re: /\bgit\s+push\b[^\n]*(?:\s--force(?:-with-lease)?\b|\s-f\b|\s\+)[^\n]*\b(?:main|master)\b|\bgit\s+push\b[^\n]*\b(?:main|master)\b[^\n]*(?:\s--force(?:-with-lease)?\b|\s-f\b)/i, why: 'force push to main or master' },
  { id: 'destroy-disk', cat: 'destructive', re: /\bmkfs(?:\.\w+)?\s+\S*\/dev\/|\bdd\b[^\n]*\bof=\/dev\/(?:sd|nvme|hd|vd|xvd|disk|mmcblk)|\bwipefs\b|\bshred\b[^\n]*\/dev\/|>\s*\/dev\/(?:sd|nvme|hd|vd|mmcblk)\w*|\bFormat-Volume\b|\bdiskpart\b[^\n]*\bclean\b/i, why: 'disk wipe or format' },
  { id: 'destroy-forkbomb', cat: 'destructive', re: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, why: 'fork bomb' },
  { id: 'destroy-chmod-root', cat: 'destructive', re: /\bchmod\s+-R\s+0?777\s+\/(?=\s|$)|\bchown\s+-R\s+\S+\s+\/(?=\s|$)/, why: 'recursive permission change on the root folder' },
];

/** Scan text; returns findings [{rule, category, line, why, excerpt}]. */
export function scanText(text) {
  const findings = [];
  const lines = String(text).split(/\r\n|\n|\r/);
  lines.forEach((line, i) => {
    for (const r of RULES) {
      const probe = r.skipBom && i === 0 ? line.replace(/^﻿/, '') : line;
      if (r.re.test(probe)) findings.push({ rule: r.id, category: r.cat, line: i + 1, why: r.why, excerpt: probe.trim().slice(0, 100) });
    }
  });
  return findings;
}

const stamp = () => new Date().toISOString().replace(/[-:.]/g, '');

/** Move a file into the quarantine folder and write its JSON report. Returns the new path. */
function quarantine(file, findings, dir, sha256) {
  fs.mkdirSync(dir, { recursive: true });
  const safe = path.basename(file).replace(/[^\w.-]/g, '_').slice(0, 80);
  let dest = path.join(dir, `${stamp()}-${safe}`);
  for (let n = 1; fs.existsSync(dest); n++) dest = path.join(dir, `${stamp()}-${n}-${safe}`);
  try {
    fs.renameSync(file, dest);
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.copyFileSync(file, dest);
    fs.unlinkSync(file);
  }
  fs.chmodSync(dest, 0o600);
  const report = { original: path.resolve(file), quarantinedTo: dest, sha256, at: new Date().toISOString(), findings };
  fs.writeFileSync(`${dest}.report.json`, `${JSON.stringify(report, null, 2)}\n`);
  return dest;
}

function listFiles(p, out) {
  const st = fs.lstatSync(p);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) if (!SKIP_DIRS.has(e.name)) listFiles(path.join(p, e.name), out);
  } else if (st.isFile()) out.push(p);
}

function main(argv) {
  const args = [];
  let doMove = true, json = false, hook = false, qdir = process.env.SHIELD_QUARANTINE_DIR || path.join(here, 'quarantine');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--no-quarantine') doMove = false;
    else if (argv[i] === '--json') json = true;
    else if (argv[i] === '--hook') { hook = true; doMove = false; }
    else if (argv[i] === '--quarantine-dir') qdir = path.resolve(argv[++i] || '');
    else args.push(argv[i]);
  }
  const reports = [];
  let scanned = 0, errors = 0;
  if (hook) {
    let input = {};
    try { input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}'); } catch (e) { process.stderr.write(`shield: hook input is not JSON: ${e.message}\n`); return 0; }
    const target = input.tool_input && input.tool_input.file_path;
    if (!target || !fs.existsSync(target)) return 0;
    args.push(target);
  }
  if (!args.length) {
    const findings = scanText(fs.readFileSync(0, 'utf8'));
    scanned = 1;
    if (findings.length) reports.push({ original: '<stdin>', quarantinedTo: null, findings });
  } else {
    const files = [];
    for (const a of args) {
      try { listFiles(a, files); } catch (e) { errors++; process.stderr.write(`shield: cannot read ${a}: ${e.message}\n`); }
    }
    for (const f of files) {
      try {
        const st = fs.statSync(f);
        if (st.size > MAX_BYTES) { process.stderr.write(`shield: skipped ${f} (over ${MAX_BYTES} bytes)\n`); continue; }
        const buf = fs.readFileSync(f);
        if (buf.subarray(0, 8000).includes(0)) continue; // binary
        scanned++;
        const findings = scanText(buf.toString('utf8'));
        if (!findings.length) continue;
        const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
        const dest = doMove && !tracked(f) ? quarantine(f, findings, qdir, sha256) : null;
        reports.push({ original: path.resolve(f), quarantinedTo: dest, sha256, findings });
      } catch (e) {
        errors++;
        process.stderr.write(`shield: cannot scan ${f}: ${e.message}\n`);
      }
    }
  }
  if (json) process.stdout.write(`${JSON.stringify({ scanned, threats: reports }, null, 2)}\n`);
  for (const r of reports) {
    process.stderr.write(`shield: THREAT in ${r.original}${r.quarantinedTo ? ` -> quarantined as ${r.quarantinedTo}` : ''}\n`);
    for (const f of r.findings.slice(0, 10)) process.stderr.write(`  line ${f.line} [${f.category}/${f.rule}] ${f.why}\n`);
  }
  if (!json && !reports.length && !errors) process.stdout.write(`shield: clean (${scanned} item${scanned === 1 ? '' : 's'} scanned)\n`);
  return reports.length ? 2 : errors ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
