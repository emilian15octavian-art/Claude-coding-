#!/usr/bin/env node
// Unattended runner: one TASKS.md item per fresh `claude -p` run → verify gate → atomic commit → next.
//
//   node scripts/run-autonomous.mjs --dry-run          # show plan + environment checks, no model call
//   node scripts/run-autonomous.mjs                    # run 1 task (default)
//   node scripts/run-autonomous.mjs --max-tasks 3 --budget 3 --push
//   node scripts/run-autonomous.mjs --trust            # mark this folder trusted in ~/.claude.json first (CI)
//
// Logs every run to .claude/logs/autonomous.jsonl (task, exit, turns, total_cost_usd, session). Stops on the first
// failure and leaves the working tree as-is for inspection; never force-pushes, never touches .env.
import { spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TASKS = path.join(ROOT, "TASKS.md");
const LOG = path.join(ROOT, ".claude/logs/autonomous.jsonl");
const GATE = path.join(ROOT, ".claude/supervisor/verify-gate.mjs");
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const MAX_TASKS = Number(opt("--max-tasks", "1"));
const BUDGET = opt("--budget", "3");
const MAX_TURNS = opt("--max-turns", "25");
const MODEL = opt("--model", "");

const git = (...a) => execFileSync("git", ["-C", ROOT, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

export function openTasks(text) {
  return text.split("\n").map((l, i) => ({ line: i, text: l })).filter((t) => /^\s*- \[ \] /.test(t.text) && !/— BLOCKED:/.test(t.text));
}

function allowedTools() {
  const s = JSON.parse(fs.readFileSync(path.join(ROOT, ".claude/settings.json"), "utf8"));
  return s.permissions?.allow || [];
}

const CLAUDE_JSON = path.join(os.homedir(), ".claude.json");
function trustState() {
  try { return Boolean(JSON.parse(fs.readFileSync(CLAUDE_JSON, "utf8")).projects?.[ROOT]?.hasTrustDialogAccepted); }
  catch (e) { if (e.code === "ENOENT") return false; throw e; }
}
function setTrust() {
  let j = {};
  try { j = JSON.parse(fs.readFileSync(CLAUDE_JSON, "utf8")); } catch (e) { if (e.code !== "ENOENT") throw e; }
  j.projects ||= {};
  j.projects[ROOT] = { ...(j.projects[ROOT] || {}), hasTrustDialogAccepted: true };
  fs.writeFileSync(CLAUDE_JSON, JSON.stringify(j, null, 2));
}

export function prompt(task) {
  return [
    "You are running UNATTENDED (no human will answer questions). Work in this repository only.",
    `Task (from TASKS.md): ${task.replace(/^\s*- \[ \] /, "")}`,
    "Rules: read CLAUDE.md first; route with .claude/mother/SKILL_ROUTER.md; never read or edit .env files; never push; this GitHub repo is the research copy (no deploys, no site changes meant for production).",
    "When done: run `node .claude/supervisor/verify-gate.mjs --strict` until it passes, change this task's line in TASKS.md from `- [ ]` to `- [x]`, then make ONE git commit with a conventional message (feat|fix|chore|docs(scope): ...).",
    "If you cannot finish (missing key, blocked network, needs the owner's decision): append ` — BLOCKED: <short reason>` to the task line, commit that, and stop.",
    "Log new mistakes with `node .claude/mother/mother.mjs bb add anti_patterns \"...\"`. End with a 3-line summary: done/blocked, files changed, verification output.",
  ].join("\n");
}

function log(entry) {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n");
}

function claudeArgs(task) {
  const a = ["-p", prompt(task), "--output-format", "json", "--permission-mode", "acceptEdits", "--max-turns", MAX_TURNS, "--max-budget-usd", BUDGET, "--allowedTools", ...allowedTools()];
  if (MODEL) a.push("--model", MODEL);
  return a;
}

const runGate = () => spawnSync(process.execPath, [GATE, "--strict"], { cwd: ROOT, encoding: "utf8" });

function main() {
  const which = spawnSync("claude", ["--version"], { encoding: "utf8" });
  const hasClaude = which.status === 0;
  const tasks = openTasks(fs.readFileSync(TASKS, "utf8"));
  const dirty = git("status", "--porcelain");
  if (flag("--trust") && !flag("--dry-run")) setTrust();
  const trusted = trustState();
  console.log(`claude: ${hasClaude ? which.stdout.trim() : "NOT FOUND"} · trusted folder: ${trusted} · open tasks: ${tasks.length} · tree: ${dirty ? "DIRTY" : "clean"}`);
  if (!trusted) console.log("note: untrusted folder: project hooks are skipped; this runner passes --allowedTools itself and runs the verify gate after each task. Use --trust (CI) or open `claude` here once (PC).");
  if (flag("--dry-run")) {
    tasks.slice(0, MAX_TASKS).forEach((t, i) => console.log(`next ${i + 1}: ${t.text.slice(0, 140)}`));
    const shown = claudeArgs("<task>").map((x) => (/[\s"]/.test(x) ? JSON.stringify(x.length > 40 ? x.slice(0, 40) + "…" : x) : x));
    console.log(`command: claude ${shown.join(" ")}`);
    const g = runGate();
    console.log(`verify gate now: ${g.status === 0 ? "PASS" : "FAIL"}${g.status ? "\n" + g.stderr.trim() : ""}`);
    return;
  }
  if (!hasClaude) { console.error("claude CLI not found (install: curl -fsSL https://claude.ai/install.sh | bash)"); process.exit(1); }
  if (dirty) { console.error("working tree is dirty: commit or stash first so each task is one clean commit"); process.exit(1); }
  for (const task of tasks.slice(0, MAX_TASKS)) {
    const head = git("rev-parse", "HEAD");
    const started = Date.now();
    const r = spawnSync("claude", claudeArgs(task.text), { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20, timeout: 60 * 60 * 1000, stdio: ["ignore", "pipe", "pipe"] });
    let out;
    try { out = JSON.parse(r.stdout); } catch { out = { parse_error: true, raw: (r.stdout || "").slice(-400) }; }
    const g = runGate();
    const after = fs.readFileSync(TASKS, "utf8").split("\n")[task.line] || "";
    const marked = /- \[x\]/.test(after) ? "done" : /— BLOCKED:/.test(after) ? "blocked" : "unmarked";
    const committed = git("rev-parse", "HEAD") !== head;
    const leftover = git("status", "--porcelain");
    const entry = {
      task: task.text.replace(/^\s*- \[ \] /, "").slice(0, 120), exit: r.status, is_error: out.is_error, subtype: out.subtype,
      num_turns: out.num_turns, total_cost_usd: out.total_cost_usd, session_id: out.session_id,
      seconds: Math.round((Date.now() - started) / 1000), gate: g.status === 0 ? "pass" : "fail", marked, committed,
      leftover: Boolean(leftover), result: String(out.result || out.raw || r.stderr || "").slice(0, 600),
    };
    log(entry);
    console.log(`${marked.toUpperCase()} · gate ${entry.gate} · commit ${committed} · $${entry.total_cost_usd ?? "?"} · ${entry.num_turns ?? "?"} turns · ${entry.task}`);
    const why = r.status !== 0 || out.is_error ? "claude run failed (see .claude/logs/autonomous.jsonl)"
      : g.status !== 0 ? g.stderr.trim() : leftover ? "uncommitted changes left (inspect them)"
      : !committed ? "no commit made" : marked === "unmarked" ? "task line not updated" : "";
    if (why) { console.error(`stopping: ${why}`); process.exit(1); }
    if (flag("--push")) git("push", "origin", "HEAD");
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
