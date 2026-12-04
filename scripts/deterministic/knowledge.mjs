#!/usr/bin/env node
// Keep .agent-core/FAILURES.md and KNOWLEDGE.json consistent (zero tokens).
//
//   node scripts/deterministic/knowledge.mjs failure --title "..." --symptom "..." --cause "..." --fix "..." --guard "..."
//   node scripts/deterministic/knowledge.mjs fact --id x --topic y --fact "..." --source "url|command|commit"
//   node scripts/deterministic/knowledge.mjs search <words>     # grep both files before solving anything
//   node scripts/deterministic/knowledge.mjs --check            # validate (run by the verify gate)
//   node scripts/deterministic/knowledge.mjs --self-test
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const FILES = { failures: path.join(ROOT, ".agent-core/FAILURES.md"), knowledge: path.join(ROOT, ".agent-core/KNOWLEDGE.json") };
const today = () => new Date().toISOString().slice(0, 10);
const SECRET = /(sk-ant-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)/;

export function checkKnowledge(text) {
  const errs = [];
  let j;
  try { j = JSON.parse(text); } catch (e) { return [`KNOWLEDGE.json: invalid JSON: ${e.message}`]; }
  const ids = new Set();
  for (const [i, f] of (j.facts || []).entries()) {
    for (const k of ["id", "topic", "fact", "source", "verified"]) if (!f[k]) errs.push(`fact #${i + 1}: missing ${k}`);
    if (f.id && ids.has(f.id)) errs.push(`fact ${f.id}: duplicate id`);
    ids.add(f.id);
    if (f.verified && !/^\d{4}-\d{2}-\d{2}$/.test(f.verified)) errs.push(`fact ${f.id}: verified must be YYYY-MM-DD`);
    if (SECRET.test(JSON.stringify(f))) errs.push(`fact ${f.id}: looks like a secret`);
  }
  return errs;
}

export function checkFailures(text) {
  const errs = [];
  const entries = text.split(/^## /m).slice(1);
  for (const e of entries) {
    const title = e.split("\n")[0].trim();
    for (const part of ["**Symptom:**", "**Root cause:**", "**Fix / workaround:**", "**Guardrail:**"]) if (!e.includes(part)) errs.push(`FAILURES.md "${title}": missing ${part}`);
    if (!/^\d{4}-\d{2}-\d{2} · /.test(title)) errs.push(`FAILURES.md "${title}": title must start with YYYY-MM-DD · `);
  }
  if (SECRET.test(text)) errs.push("FAILURES.md: looks like it contains a secret");
  return errs;
}

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) o[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") ? true : argv[++i];
  return o;
}

export function addFailure(file, a) {
  for (const k of ["title", "symptom", "cause", "fix", "guard"]) if (!a[k]) throw new Error(`--${k} is required`);
  const entry = `\n## ${today()} · ${a.title}\n- **Symptom:** ${a.symptom}\n- **Root cause:** ${a.cause}\n- **Fix / workaround:** ${a.fix}\n- **Guardrail:** ${a.guard}\n`;
  const next = fs.readFileSync(file, "utf8").replace(/\n*$/, "\n") + entry;
  const errs = checkFailures(next);
  if (errs.length) throw new Error(errs.join("; "));
  fs.writeFileSync(file, next);
}

export function addFact(file, a) {
  for (const k of ["id", "topic", "fact", "source"]) if (!a[k]) throw new Error(`--${k} is required`);
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  j.facts = (j.facts || []).filter((f) => f.id !== a.id);
  j.facts.push({ id: a.id, topic: a.topic, fact: a.fact, source: a.source, verified: a.verified || today() });
  const text = JSON.stringify(j, null, 2) + "\n";
  const errs = checkKnowledge(text);
  if (errs.length) throw new Error(errs.join("; "));
  fs.writeFileSync(file, text);
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "knowledge-"));
  const ff = path.join(t, "F.md"), kf = path.join(t, "K.json");
  fs.writeFileSync(ff, "# Failures\n"); fs.writeFileSync(kf, '{"facts":[]}');
  addFailure(ff, { title: "x", symptom: "s", cause: "c", fix: "f", guard: "g" });
  ok("failure entry passes check", checkFailures(fs.readFileSync(ff, "utf8")).length === 0);
  let threw = false; try { addFailure(ff, { title: "y", symptom: "s" }); } catch { threw = true; }
  ok("incomplete failure rejected", threw);
  ok("missing part detected", checkFailures("## 2026-01-01 · t\n- **Symptom:** s\n").length === 3);
  addFact(kf, { id: "a", topic: "t", fact: "f", source: "s" }); addFact(kf, { id: "a", topic: "t", fact: "f2", source: "s" });
  ok("fact upsert by id", JSON.parse(fs.readFileSync(kf, "utf8")).facts.length === 1);
  threw = false; try { addFact(kf, { id: "b", topic: "t", fact: "f" }); } catch { threw = true; }
  ok("fact without source rejected", threw);
  ok("secret rejected", checkKnowledge(JSON.stringify({ facts: [{ id: "s", topic: "t", fact: "ghp_" + "a".repeat(36), source: "x", verified: "2026-01-01" }] })).length === 1);
  fs.rmSync(t, { recursive: true, force: true });
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === "--self-test") return selfTest();
  if (cmd === "--check") {
    const errs = [...checkKnowledge(fs.readFileSync(FILES.knowledge, "utf8")), ...checkFailures(fs.readFileSync(FILES.failures, "utf8"))];
    if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
    console.log("knowledge base OK");
    return;
  }
  if (cmd === "failure") { addFailure(FILES.failures, args(rest)); console.log("failure recorded"); return; }
  if (cmd === "fact") { addFact(FILES.knowledge, args(rest)); console.log("fact recorded"); return; }
  if (cmd === "search") {
    const words = rest.map((w) => w.toLowerCase());
    const hit = (s) => words.every((w) => s.toLowerCase().includes(w));
    for (const e of fs.readFileSync(FILES.failures, "utf8").split(/^## /m).slice(1)) if (hit(e)) console.log(`FAILURE: ${e.split("\n")[0]}`);
    for (const f of JSON.parse(fs.readFileSync(FILES.knowledge, "utf8")).facts) if (hit(JSON.stringify(f))) console.log(`FACT ${f.id}: ${f.fact}`);
    return;
  }
  console.error("usage: knowledge.mjs failure|fact|search|--check|--self-test");
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
