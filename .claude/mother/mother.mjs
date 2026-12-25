#!/usr/bin/env node
// Mother system CLI: the shared brain every Claude session, subagent and CLI worker reads.
//
//   node .claude/mother/mother.mjs router                 # rebuild SKILL_ROUTER.md from .claude/skills/*/SKILL.md
//   node .claude/mother/mother.mjs session-start          # <= 10-line sync summary (SessionStart hook stdout)
//   node .claude/mother/mother.mjs bb get [section]       # read BLACKBOARD.json
//   node .claude/mother/mother.mjs bb add <section> <json|text> [--by NAME]
//                                                         # append to active_objectives | recent_discoveries | anti_patterns
//   node .claude/mother/mother.mjs --self-test
//
// Writes are atomic (temp file + rename) and deduplicated, so parallel sessions can't corrupt the files.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRAIN = path.resolve(HERE, "..");
export const PATHS = {
  skills: path.join(BRAIN, "skills"),
  router: path.join(HERE, "SKILL_ROUTER.md"),
  blackboard: path.join(HERE, "BLACKBOARD.json"),
  registry: path.join(HERE, "API_REGISTRY.json"),
};
const SECTIONS = ["active_objectives", "recent_discoveries", "anti_patterns"];
const LIMITS = { active_objectives: 10, recent_discoveries: 40, anti_patterns: 60 };

// Intent -> keywords (whole words, matched against skill name + description).
export const INTENTS = {
  "viral-hooks": ["hook", "hooks", "viral", "reels", "shorts", "tiktok", "trend", "short-form", "scroll-stopping"],
  "cia-psychology": ["psychology", "persuasion", "bias", "biases", "influence", "habit", "motivation", "social proof", "stepps"],
  "music-seo": ["seo", "keywords", "algorithm", "metadata", "launch", "release", "search optimization"],
  "copy-voice": ["copy", "copywriting", "caption", "headline", "messaging", "voice"],
  "community": ["community", "discord", "members", "superfans", "belonging", "collab", "collabs"],
  "cro-ux": ["conversion", "cro", "ux", "ui", "design", "landing", "onboarding", "retention", "funnel", "website"],
  "beat-sync": ["beat", "bpm", "lyric", "lyrics", "audio", "music video", "clip"],
  "cloud-failover": ["failover", "rate-limit", "429", "fallback", "cloud", "router"],
  "api-integration": ["api", "apis", "mcp", "tool use", "endpoint", "sdk", "integration"],
  "verify-ship": ["verify", "tests", "hook", "hooks", "ci", "headless", "scheduled", "automation"],
  "career": ["job", "jobs", "cv", "interview", "salary", "career", "phd", "sponsors"],
  "brain-ops": ["skill.md", "registry", "revenue", "brain", "library"],
  scholar: ["phd", "doctorate", "thesis", "scholarship", "scholarships", "academy"],
  "decisions-risk": ["probability", "odds", "risk", "simulate"],
  forms: ["form", "forms", "blanks", "signature", "declaration"],
  career: ["job", "jobs", "cv", "interview", "scholarships", "phd", "career-ops"],
  legal: ["lawyer", "lawyers", "legal", "chargebacks", "refunds"],
};

export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  if (!m) return out;
  const lines = m[1].split("\n");
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if (/^[>|][+-]?$/.test(val)) {
      const block = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === "")) block.push(lines[++i].trim());
      val = block.join(" ").trim();
    }
    out[kv[1]] = val.replace(/^["']|["']$/g, "").trim();
  }
  return out;
}

// An intent is skipped when the skill text says it is about something else (e.g. Claude Code "hooks").
export const EXCLUDE = { "viral-hooks": ["claude code", "pretooluse", "posttooluse", "skill.md"] };
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function intentsFor(name, desc) {
  const hay = `${name.replace(/-/g, " ")} ${desc}`.toLowerCase();
  const scored = Object.entries(INTENTS)
    .map(([intent, words]) => [intent, (EXCLUDE[intent] || []).some((x) => hay.includes(x)) ? 0 : words.filter((w) => new RegExp(`\\b${esc(w)}\\b`).test(hay)).length])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  return scored.slice(0, 2).map(([i]) => i);
}

export function loadSkills(dir = PATHS.skills) {
  const out = [];
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const f = path.join(dir, name, "SKILL.md");
    if (!fs.existsSync(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    const fm = frontmatter(text);
    out.push({ name, desc: fm.description || "", text, honed: (text.match(/<!-- honed:(\d{4}-\d{2}-\d{2})/g) || []).length });
  }
  return out;
}

// Cross-pollination: a skill "pairs with" every installed skill its own text names.
export function pairsFor(skill, names) {
  return names.filter((n) => {
    if (n === skill.name) return false;
    // one-word names (social, launch) are common words: require an explicit reference
    const re = n.includes("-") ? `(^|[^a-z0-9-])${esc(n)}([^a-z0-9-]|$)` : `\`${esc(n)}\`|\\b(see|use|invoke|route to|hands? (it )?to)\\s+${esc(n)}\\b`;
    return new RegExp(re, "i").test(skill.text);
  }).slice(0, 4);
}

export function buildRouter(skills) {
  const names = skills.map((s) => s.name);
  const byIntent = Object.fromEntries(Object.keys(INTENTS).map((i) => [i, []]));
  for (const s of skills) for (const i of intentsFor(s.name, s.desc)) byIntent[i].push(s.name);
  const lines = [
    "# Skill router (generated by `node .claude/mother/mother.mjs router`; do not edit by hand)",
    "",
    "Match the task to an intent, then invoke those skills by name (Skill tool). Subagents: pass the skill names in your prompt.",
    "",
    "| Intent | Skills |",
    "| :--- | :--- |",
  ];
  for (const [intent, list] of Object.entries(byIntent)) lines.push(`| ${intent} | ${list.length ? list.map((n) => `\`${n}\``).join(" ") : "_none yet: skill-hunter candidate_"} |`);
  const pairs = skills.map((s) => [s.name, pairsFor(s, names)]).filter(([, p]) => p.length).slice(0, 18);
  lines.push("", "## Pairs (a skill names these; load them together)", "");
  for (const [n, p] of pairs) lines.push(`- \`${n}\` → ${p.map((x) => `\`${x}\``).join(", ")}`);
  const honed = skills.filter((s) => s.honed).map((s) => `\`${s.name}\` (${s.honed})`);
  lines.push("", `Honed skills (field notes from evidence): ${honed.length ? honed.join(", ") : "none yet"}. Total skills: ${skills.length}.`);
  return lines.slice(0, 59).join("\n") + "\n";
}

// ---------- blackboard ----------
export function readJson(f, dflt) {
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { if (e.code === "ENOENT") return dflt; throw new Error(`${f}: ${e.message}`); }
}
export function writeJsonAtomic(f, data) {
  const tmp = `${f}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, f);
}
export function bbAdd(file, section, item, by = "claude") {
  if (!SECTIONS.includes(section)) throw new Error(`section must be one of ${SECTIONS.join(", ")}`);
  const bb = readJson(file, { updated: null, active_objectives: [], recent_discoveries: [], anti_patterns: [] });
  const entry = typeof item === "string" ? { text: item } : item;
  const key = JSON.stringify(entry.text ?? entry.name ?? entry);
  bb[section] = (bb[section] || []).filter((e) => JSON.stringify(e.text ?? e.name ?? e) !== key);
  bb[section].push({ ...entry, by, date: new Date().toISOString().slice(0, 10) });
  bb[section] = bb[section].slice(-LIMITS[section]);
  bb.updated = new Date().toISOString();
  writeJsonAtomic(file, bb);
  return bb;
}

export function sessionStart() {
  const bb = readJson(PATHS.blackboard, {});
  const reg = readJson(PATHS.registry, { apis: [] });
  const skills = loadSkills();
  const top = (bb.active_objectives || []).slice(0, 3).map((o, i) => `${i + 1}) ${o.text}`).join(" ");
  const anti = (bb.anti_patterns || []).slice(-3).map((a) => a.text).join(" · ");
  const live = (reg.apis || []).filter((a) => a.health_status === "ok").map((a) => a.name);
  const ready = (reg.apis || []).filter((a) => a.health_status === "needs_key").length;
  const blocked = (reg.apis || []).filter((a) => a.health_status === "blocked_here").length;
  return [
    "[mother] Shared brain: .claude/mother/ (SKILL_ROUTER.md, BLACKBOARD.json, API_REGISTRY.json).",
    `[mother] ${skills.length} skills; route by intent with .claude/mother/SKILL_ROUTER.md before starting work.`,
    `[mother] Top objectives: ${top || "none set"}`,
    `[mother] Avoid (anti-patterns): ${anti || "none logged"}`,
    `[mother] APIs: reachable ${live.join(", ") || "none from the last probe"}${blocked ? ` · ${blocked} blocked by that environment's network` : ""} · ${ready} need a free key (API_REGISTRY.json).`,
    "[mother] Log discoveries/mistakes: node .claude/mother/mother.mjs bb add recent_discoveries|anti_patterns \"...\"",
    "[mother] Big tasks: run the council (.claude/agents: strategist-planner → skeptic-reviewer → builder-implementer → holy-ghost); research: scout-hunter; content: viral-content-architect.",
  ].join("\n");
}

function selfTest() {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "mother-"));
  let fail = 0;
  const ok = (label, cond) => { if (cond) console.log(`ok   ${label}`); else { fail++; console.error(`FAIL ${label}`); } };
  const sk = path.join(t, "skills");
  for (const [n, d, body] of [["hook-writer", "Write viral hooks for reels and shorts.", "Pairs with caption-writer."], ["caption-writer", "Write captions and copy.", ""], ["builder", "Guided journey to rebuild a micro service.", ""]]) {
    fs.mkdirSync(path.join(sk, n), { recursive: true });
    fs.writeFileSync(path.join(sk, n, "SKILL.md"), `---\nname: ${n}\ndescription: ${d}\n---\n${body}\n`);
  }
  const skills = loadSkills(sk);
  ok("loads skills", skills.length === 3);
  ok("intent viral-hooks", intentsFor("hook-writer", skills[1].desc).includes("viral-hooks"));
  ok("no substring intents (build/micro)", intentsFor("builder", "Guided journey to rebuild a micro service.").length === 0);
  ok("pairs from text", pairsFor(skills.find((s) => s.name === "hook-writer"), skills.map((s) => s.name)).join() === "caption-writer");
  ok("claude code hooks are not viral hooks", !intentsFor("claude-code-automation", "Add a PreToolUse hook in Claude Code").includes("viral-hooks"));
  ok("one-word names need explicit reference", pairsFor({ name: "a", text: "great social proof" }, ["social"]).length === 0 && pairsFor({ name: "a", text: "for organic posts see social." }, ["social"]).length === 1);
  ok("router under 60 lines", buildRouter(skills).split("\n").length < 60);
  const bb = path.join(t, "bb.json");
  bbAdd(bb, "anti_patterns", "x", "a"); bbAdd(bb, "anti_patterns", "x", "b"); bbAdd(bb, "anti_patterns", "y");
  const data = readJson(bb, {});
  ok("blackboard dedupes (latest writer wins, order kept)", data.anti_patterns.length === 2 && data.anti_patterns[0].text === "x" && data.anti_patterns[0].by === "b" && data.anti_patterns[1].text === "y");
  let threw = false; try { bbAdd(bb, "nope", "z"); } catch { threw = true; }
  ok("blackboard rejects unknown section", threw);
  for (let i = 0; i < 15; i++) bbAdd(bb, "active_objectives", `o${i}`);
  ok("objectives capped at 10", readJson(bb, {}).active_objectives.length === 10);
  ok("no tmp files left", fs.readdirSync(t).every((f) => !f.endsWith(".tmp")));
  fs.rmSync(t, { recursive: true, force: true });
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === "--self-test") return selfTest();
  if (cmd === "router") { fs.writeFileSync(PATHS.router, buildRouter(loadSkills())); console.log(`wrote ${path.relative(process.cwd(), PATHS.router)}`); return; }
  if (cmd === "session-start") { console.log(sessionStart()); return; }
  if (cmd === "bb" && rest[0] === "get") { const bb = readJson(PATHS.blackboard, {}); console.log(JSON.stringify(rest[1] ? bb[rest[1]] : bb, null, 2)); return; }
  if (cmd === "bb" && rest[0] === "add") {
    const byIdx = rest.indexOf("--by");
    const by = byIdx > 0 ? rest[byIdx + 1] : "claude";
    const raw = rest.slice(2, byIdx > 0 ? byIdx : undefined).join(" ");
    let item = raw; try { item = JSON.parse(raw); } catch { /* plain text entry */ }
    bbAdd(PATHS.blackboard, rest[1], item, by);
    console.log(`added to ${rest[1]}`);
    return;
  }
  console.error("usage: mother.mjs router | session-start | bb get [section] | bb add <section> <text|json> [--by NAME] | --self-test");
  process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
