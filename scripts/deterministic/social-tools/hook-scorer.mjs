#!/usr/bin/env node
// Hook scorer: transparent 0-100 heuristic for the opening line / first on-screen text of a post.
// It explains every point; it is a writing aid, not a prediction of views.
//
//   node scripts/deterministic/social-tools/hook-scorer.mjs "Nobody told us faith would sound this heavy"
//   node scripts/deterministic/social-tools/hook-scorer.mjs --compare "hook one" "hook two" "hook three"
//   node scripts/deterministic/social-tools/hook-scorer.mjs --json "..."   |   --self-test
import path from "node:path";
import { fileURLToPath } from "node:url";

const OPENERS = /^(why|how|what|who|stop|wait|nobody|no one|never|this|we|you|pov|imagine|here's|the day|i|my)\b/i;
const CURIOSITY = /\b(why|secret|nobody|never|before|after|truth|until|almost|finally|wrong|what happened|the reason|you won't|didn't expect)\b/i;
const CONTRAST = /\b(but|yet|instead|vs\.?|versus|not|without|despite)\b/i;
const EMOTION = /\b(faith|doubt|grace|pain|fear|heavy|broken|lost|alive|hope|rage|debt|night|scream|pray|prayer|fall|rise)\b/i;
const VAGUE = /\b(amazing|awesome|incredible|best ever|epic|insane|crazy|must see|check (this|it) out|new video|link in bio)\b/i;
const BAIT = /\b(you won't believe|gone wrong|100% real|not clickbait|shocking)\b/i;

export function scoreHook(raw) {
  const text = String(raw || "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const parts = [];
  const add = (pts, why) => parts.push({ pts, why });
  if (!words.length) return { text, score: 0, parts: [{ pts: 0, why: "empty" }], grade: "F" };
  // length: 4-12 words reads in the first 1-2 seconds
  if (words.length >= 4 && words.length <= 12) add(20, `${words.length} words: readable in about 2 seconds`);
  else if (words.length <= 16) add(10, `${words.length} words: a little long for the first frame`);
  else add(0, `${words.length} words: too long for a hook (aim for 4-12)`);
  if (OPENERS.test(text)) add(15, "opens with a pattern-interrupt word");
  if (/\?\s*$/.test(text) || CURIOSITY.test(text)) add(15, "opens a curiosity gap (question or withheld answer)");
  if (CONTRAST.test(text)) add(10, "has tension or contrast");
  if (/\d/.test(text)) add(10, "specific number or detail");
  if (EMOTION.test(text)) add(15, "emotional, on-theme word for the band");
  if (/\b(you|your)\b/i.test(text)) add(5, "speaks to the viewer");
  if (VAGUE.test(text)) add(-15, "vague hype word (say what is actually there)");
  if (BAIT.test(text)) add(-20, "bait phrase that over-promises (hooks must stay true)");
  const letters = text.replace(/[^A-Za-z]/g, "");
  if (letters.length > 8 && letters.replace(/[^A-Z]/g, "").length / letters.length > 0.6) add(-10, "mostly capitals reads as shouting");
  const emoji = (text.match(/\p{Extended_Pictographic}/gu) || []).length;
  if (emoji > 2) add(-5, `${emoji} emoji crowd the hook`);
  if (/#/.test(text)) add(-5, "hashtags belong in the caption, not the hook");
  const score = Math.max(0, Math.min(100, parts.reduce((n, p) => n + p.pts, 0) + 10)); // +10 base for a non-empty hook
  return { text, score, grade: grade(score), parts };
}

export function grade(s) {
  return s >= 90 ? "A+" : s >= 80 ? "A" : s >= 70 ? "B" : s >= 60 ? "C" : s >= 45 ? "D" : "F";
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const strong = scoreHook("Why does grace sound this heavy?");
  const weak = scoreHook("Check out our amazing new video, link in bio!!! #metal #music");
  ok("strong on-theme question scores >= 70", strong.score >= 70);
  ok("vague hype + hashtags scores < 40", weak.score < 40);
  ok("bait phrase penalised", scoreHook("You won't believe what happened at our gig").parts.some((p) => p.pts === -20));
  ok("empty is 0/F", scoreHook("").score === 0 && scoreHook("").grade === "F");
  ok("score always 0-100", [strong, weak, scoreHook("a ".repeat(60))].every((r) => r.score >= 0 && r.score <= 100));
  ok("every point explained", strong.parts.every((p) => p.why.length > 5));
  ok("grades", grade(95) === "A+" && grade(72) === "B" && grade(10) === "F");
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main(argv) {
  if (argv.includes("--self-test")) return selfTest();
  const json = argv.includes("--json");
  const hooks = argv.filter((a) => !a.startsWith("--"));
  if (!hooks.length) { console.error('usage: hook-scorer.mjs [--compare] [--json] "hook" ["hook2" ...] | --self-test'); process.exit(2); }
  const results = hooks.map(scoreHook).sort((a, b) => (argv.includes("--compare") ? b.score - a.score : 0));
  if (json) { console.log(JSON.stringify(results, null, 2)); return; }
  for (const r of results) {
    console.log(`${String(r.score).padStart(3)}/100  ${r.grade.padEnd(2)}  ${r.text}`);
    for (const p of r.parts) console.log(`         ${p.pts >= 0 ? "+" : ""}${p.pts}  ${p.why}`);
  }
  console.log("Heuristic writing aid (rules shown above), not a view prediction.");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
