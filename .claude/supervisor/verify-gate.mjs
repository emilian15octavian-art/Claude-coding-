#!/usr/bin/env node
// Verify gate: deterministic checks before a turn ends, a task is marked done, or an unattended run commits.
//
//   node .claude/supervisor/verify-gate.mjs            # hook mode (Stop/TaskCompleted): exit 2 + stderr on failure, capped
//   node .claude/supervisor/verify-gate.mjs --strict   # runners/CI: exit 1 on failure, no cap
//   node .claude/supervisor/verify-gate.mjs --reset    # UserPromptSubmit: clear the retry counter
//   node .claude/supervisor/verify-gate.mjs --self-test
//
// Checks only what changed (uncommitted + untracked + commits not on origin/main):
//   1 anti-sabotage (added lines in code: TODO/FIXME/not implemented/@ts-ignore/@ts-nocheck/as any/.skip/.only/empty catch)
//   2 secrets (added lines, any file)   3 JSON parses   4 syntax (node --check, py_compile, bash -n)
//   5 brain self-tests when .claude code changed   6 `claude plugin validate` when skills changed
//   7 site build (npm run build) when site files changed
// Hook mode blocks at most 5 times in a row, then lets the turn end and logs it (an outage must not trap the session).
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const CAP = 5;
const CODE = /\.(m?js|cjs|tsx?|py|sh|ps1|ya?ml|astro|vue|svelte)$/i;
// Files that define these patterns on purpose (scanners and their tests).
const PATTERN_FILES = [".claude/shield/shield.mjs", ".claude/supervisor/verify-gate.mjs", ".claude/skill-hunter/hunt.mjs", ".claude/tools/hone-skills.mjs", ".claude/skills/verify-work/scripts/check.sh"];
export const SABOTAGE = [
  ["TODO/FIXME", /\b(TODO|FIXME|XXX)\b/],
  ["not implemented", /not (yet )?implemented/i],
  ["@ts-ignore/@ts-nocheck", /@ts-(ignore|nocheck)/],
  ["as any", /\bas any\b/],
  ["skipped/only test", /\b(it|test|describe)\.(skip|only)\(|\bx(it|describe)\(|@pytest\.mark\.skip|@unittest\.skip/],
  ["empty catch", /catch\s*(\([^)]*\))?\s*\{\s*\}|except[^:\n]*:\s*pass\b/],
];
export const SECRETS = /(sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|AIza[0-9A-Za-z_-]{35})/;
const SITE = /^(src|public|worker|functions)\/|^(astro\.config\.mjs|package\.json|package-lock\.json|tsconfig\.json|wrangler\.jsonc)$/;
const SELF_TESTS = [".claude/mother/mother.mjs", ".claude/tools/hone-skills.mjs", ".claude/tools/api-scout.mjs", ".claude/tools/api-clients.mjs", ".claude/skill-hunter/hunt.mjs", ".claude/supervisor/verify-gate.mjs", "scripts/storage/reclaim-space.mjs", "scripts/storage/space-pooler.mjs", "scripts/deterministic/knowledge.mjs", "scripts/deterministic/social-tools/hook-scorer.mjs", "scripts/deterministic/social-tools/beat-timer.mjs", "scripts/deterministic/social-tools/post-linter.mjs", ".claude/shield/shield.mjs", "scripts/finance/walkforward.mjs", "scripts/finance/prop-rules.mjs", "scripts/finance/paper-desk.mjs", "scripts/agency/agency.mjs"];

const git = (root, argv) => execFileSync("git", ["-C", root, ...argv], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });

export function vendoredDirs(root) {
  try { return Object.keys(JSON.parse(fs.readFileSync(path.join(root, ".claude/skill-hunter/installed.json"), "utf8")).skills).map((n) => `.claude/skills/${n}/`); }
  catch (e) { if (e.code === "ENOENT") return []; throw e; }
}

export function changes(root) {
  let base = null;
  try { git(root, ["rev-parse", "--verify", "-q", "origin/main"]); base = git(root, ["merge-base", "HEAD", "origin/main"]).trim(); } catch { base = null; } // no remote (fresh repo): diff against HEAD only
  const diffArgs = base ? [base] : ["HEAD"];
  let patch = "";
  try { patch = git(root, ["diff", "-U0", "--no-color", ...diffArgs]); } catch { patch = git(root, ["diff", "-U0", "--no-color"]); }
  const untracked = git(root, ["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean);
  const added = new Map(); // file -> [[lineNo, text]]
  let file = null, ln = 0;
  for (const line of patch.split("\n")) {
    if (line.startsWith("+++ ")) { file = line.slice(4).replace(/^b\//, ""); if (file === "/dev/null") file = null; continue; }
    const h = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)/);
    if (h) { ln = Number(h[1]); continue; }
    if (file && line.startsWith("+") && !line.startsWith("+++")) { (added.get(file) || added.set(file, []).get(file)).push([ln, line.slice(1)]); ln++; }
  }
  for (const f of untracked) {
    const p = path.join(root, f);
    if (!fs.statSync(p).isFile() || fs.statSync(p).size > 2_000_000) continue;
    added.set(f, fs.readFileSync(p, "utf8").split("\n").map((t, i) => [i + 1, t]));
  }
  const files = [...new Set([...added.keys(), ...git(root, ["diff", "--name-only", ...diffArgs]).split("\n").filter(Boolean)])].filter((f) => fs.existsSync(path.join(root, f)));
  return { added, files };
}

export function scan(added, vendored = []) {
  const errs = [];
  for (const [file, lines] of added) {
    const isVendored = vendored.some((d) => file.startsWith(d));
    for (const [n, text] of lines) {
      if (SECRETS.test(text)) errs.push(`${file}:${n}: possible secret (remove it and rotate the key)`);
      if (!CODE.test(file) || isVendored || PATTERN_FILES.includes(file)) continue;
      for (const [label, re] of SABOTAGE) if (re.test(text)) errs.push(`${file}:${n}: ${label}: ${text.trim().slice(0, 120)}`);
    }
  }
  return errs;
}

function run(cmd, argv, root, timeout = 240_000) {
  const r = spawnSync(cmd, argv, { cwd: root, encoding: "utf8", timeout, maxBuffer: 32 << 20 });
  if (r.error) return { ok: false, out: `${cmd}: ${r.error.code || r.error.message}` };
  return { ok: r.status === 0, out: `${r.stdout || ""}${r.stderr || ""}`.trim().split("\n").slice(-12).join("\n") };
}

export function checks(root) {
  const { added, files } = changes(root);
  if (!files.length) return { errs: [], ran: ["nothing changed"] };
  const errs = scan(added, vendoredDirs(root));
  const ran = [`scan ${files.length} changed file(s)`];
  for (const f of files) {
    const p = path.join(root, f);
    if (f.endsWith(".json")) { try { JSON.parse(fs.readFileSync(p, "utf8")); } catch (e) { errs.push(`${f}: invalid JSON: ${e.message}`); } }
    else if (/\.(m?js|cjs)$/.test(f)) { const r = run(process.execPath, ["--check", p], root, 30_000); if (!r.ok) errs.push(`${f}: syntax: ${r.out}`); }
    else if (f.endsWith(".py")) { const r = run("python3", ["-m", "py_compile", p], root, 30_000); if (!r.ok) errs.push(`${f}: syntax: ${r.out}`); }
    else if (f.endsWith(".sh")) { const r = run("bash", ["-n", p], root, 30_000); if (!r.ok) errs.push(`${f}: syntax: ${r.out}`); }
  }
  if (files.some((f) => (f.startsWith(".claude/") || f.startsWith("scripts/")) && CODE.test(f))) {
    for (const t of SELF_TESTS) {
      if (!fs.existsSync(path.join(root, t)) || (t === ".claude/supervisor/verify-gate.mjs" && process.env.VERIFY_GATE_INNER)) continue;
      const r = spawnSync(process.execPath, [t, "--self-test"], { cwd: root, encoding: "utf8", timeout: 120_000, env: { ...process.env, VERIFY_GATE_INNER: "1" } });
      ran.push(`self-test ${t}`);
      if (r.status !== 0) errs.push(`${t} --self-test failed:\n${`${r.stdout}${r.stderr}`.trim().split("\n").slice(-8).join("\n")}`);
    }
  }
  if (files.some((f) => f.startsWith(".agent-core/"))) {
    const r = run(process.execPath, ["scripts/deterministic/knowledge.mjs", "--check"], root, 30_000);
    ran.push("knowledge --check");
    if (!r.ok) errs.push(`knowledge base invalid:\n${r.out}`);
  }
  if (files.some((f) => f.startsWith(".claude/skills/"))) {
    const r = run("claude", ["plugin", "validate", ".claude/skills"], root, 60_000);
    ran.push("claude plugin validate");
    if (!r.ok) errs.push(r.out.startsWith("claude: ENOENT") ? "claude CLI not found: cannot validate skills (install Claude Code)" : `skills invalid:\n${r.out}`);
  }
  if (files.some((f) => SITE.test(f))) {
    ran.push("npm run build");
    if (!fs.existsSync(path.join(root, "node_modules"))) errs.push("site files changed but node_modules is missing: run `npm ci`, then retry (build not verified)");
    else { const r = run("npm", ["run", "build"], root, 600_000); if (!r.ok) errs.push(`npm run build failed:\n${r.out}`); }
  }
  return { errs, ran };
}

// ---------- retry counter (hook mode) ----------
function counterFile(root) { return path.join(root, ".claude/logs/verify-gate.json"); }
function readCounter(root) { try { return JSON.parse(fs.readFileSync(counterFile(root), "utf8")); } catch (e) { if (e.code === "ENOENT") return { consecutive: 0 }; throw e; } }
function writeCounter(root, data) { fs.mkdirSync(path.dirname(counterFile(root)), { recursive: true }); fs.writeFileSync(counterFile(root), JSON.stringify(data, null, 2) + "\n"); }

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "gate-"));
  const sh = (argv) => git(t, argv);
  sh(["init", "-q"]); sh(["config", "user.email", "t@t"]); sh(["config", "user.name", "t"]);
  fs.writeFileSync(path.join(t, "a.mjs"), "export const a = 1;\n"); sh(["add", "-A"]); sh(["commit", "-qm", "init"]);
  ok("clean tree passes", checks(t).errs.length === 0);
  const bad = (name, body, label) => { fs.writeFileSync(path.join(t, name), body); const e = checks(t).errs; fs.rmSync(path.join(t, name)); return e.some((x) => x.includes(label)); };
  ok("TODO blocked", bad("b.mjs", "// TODO later\nexport const b = 2;\n", "TODO"));
  ok("as any blocked", bad("c.ts", "const x = y as any;\n", "as any"));
  ok("empty catch blocked", bad("d.mjs", "try { f(); } catch {}\n", "empty catch"));
  ok("test.skip blocked", bad("e.test.mjs", "test.skip('x', () => {});\n", "skipped"));
  ok("@ts-ignore blocked", bad("f.ts", "// @ts-ignore\nconst a = 1;\n", "@ts-ignore"));
  ok("secret blocked in any file", bad("notes.md", "key: ghp_" + "a".repeat(36) + "\n", "secret"));
  ok("TODO in markdown allowed", !bad("g.md", "TODO list for humans\n", "TODO"));
  ok("syntax error blocked", bad("h.mjs", "export const = ;\n", "syntax"));
  ok("bad JSON blocked", bad("i.json", "{bad", "invalid JSON"));
  fs.writeFileSync(path.join(t, "a.mjs"), "export const a = 2; // TODO\n");
  ok("modified tracked file scanned", checks(t).errs.some((x) => x.includes("a.mjs") && x.includes("TODO")));
  fs.rmSync(t, { recursive: true, force: true });
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function readStdin() {
  if (process.stdin.isTTY) return {};
  let s = "";
  try { s = fs.readFileSync(0, "utf8"); } catch (e) { if (e.code !== "EAGAIN") throw e; return {}; } // EAGAIN: no hook input piped
  return s.trim() ? JSON.parse(s) : {};
}

function main(argv) {
  if (argv.includes("--self-test")) return selfTest();
  const input = argv.includes("--strict") || argv.includes("--reset") ? {} : readStdin();
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
  if (argv.includes("--reset")) { writeCounter(root, { consecutive: 0, reset: new Date().toISOString() }); return; }
  const { errs, ran } = checks(root);
  if (argv.includes("--strict")) {
    if (errs.length) { console.error(`verify-gate FAILED (${errs.length}):\n- ${errs.join("\n- ")}`); process.exit(1); }
    console.log(`verify-gate PASSED (${ran.join("; ")})`);
    return;
  }
  const c = readCounter(root);
  if (!errs.length) { if (c.consecutive) writeCounter(root, { consecutive: 0, passed: new Date().toISOString() }); return; }
  const n = (c.consecutive || 0) + 1;
  if (n > CAP) {
    writeCounter(root, { consecutive: 0, gaveUp: new Date().toISOString(), lastErrors: errs.slice(0, 20) });
    console.error(`verify-gate: still failing after ${CAP} attempts; letting the turn end. Tell the user exactly what is unresolved:\n- ${errs.slice(0, 10).join("\n- ")}`);
    return;
  }
  writeCounter(root, { consecutive: n, last: new Date().toISOString(), lastErrors: errs.slice(0, 20) });
  console.error(`verify-gate blocked (attempt ${n}/${CAP}). Fix the root cause, don't weaken checks:\n- ${errs.join("\n- ")}`);
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) main(process.argv.slice(2));
