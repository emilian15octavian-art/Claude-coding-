#!/usr/bin/env node
// Post linter: checks a drafted post against platform format and Bleeding Debts 316 brand rules before it goes to the hive.
//
//   node scripts/deterministic/social-tools/post-linter.mjs post.json      # one post or an array of posts
//   echo '{...}' | node scripts/deterministic/social-tools/post-linter.mjs -
//   node scripts/deterministic/social-tools/post-linter.mjs --self-test
// Post fields: platform (key in platforms.json), caption, title?, width?, height?, duration_s?, hashtags? (array),
//              ai_generated? (bool), logo_position? (top-left|top-right|center|bottom-...), text_regions? [{top_pct,bottom_pct}]
// Exit 1 when any ERROR is found; WARN alone exits 0.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CONFIG = JSON.parse(fs.readFileSync(path.join(HERE, "platforms.json"), "utf8"));

function ratio(w, h) {
  const g = (a, b) => (b ? g(b, a % b) : a);
  const d = g(w, h);
  return `${w / d}:${h / d}`;
}
const near = (w, h, want) => { const [a, b] = want.split(":").map(Number); return Math.abs(w / h - a / b) < 0.02; };

export function lint(post, cfg = CONFIG) {
  const out = [];
  const err = (m) => out.push({ level: "ERROR", msg: m });
  const warn = (m) => out.push({ level: "WARN", msg: m });
  const p = cfg.platforms[post.platform];
  if (!p) return [{ level: "ERROR", msg: `unknown platform "${post.platform}" (use one of: ${Object.keys(cfg.platforms).join(", ")})` }];
  const limit = (cond, m) => (p.verified ? err(m) : warn(`${m} (limit not verified yet: ${p.source})`));
  const caption = String(post.caption || "");
  if (p.caption_max && caption.length > p.caption_max) limit(false, `caption ${caption.length} chars > ${p.caption_max}`);
  if (p.title_max && String(post.title || "").length > p.title_max) limit(false, `title ${String(post.title).length} chars > ${p.title_max}`);
  const tags = post.hashtags || caption.match(/#[\p{L}\p{N}_]+/gu) || [];
  if (p.hashtags_max && tags.length > p.hashtags_max) limit(false, `${tags.length} hashtags > ${p.hashtags_max}`);
  if (p.duration_max_s && post.duration_s > p.duration_max_s) limit(false, `duration ${post.duration_s}s > ${p.duration_max_s}s`);
  if (post.width && post.height) {
    const wants = [].concat(p.aspect || []);
    if (wants.length && !wants.some((w) => near(post.width, post.height, w))) err(`aspect ${ratio(post.width, post.height)} (${post.width}x${post.height}) is not ${wants.join(" or ")}`);
  }
  // brand rules (always errors: they come from the owner)
  for (const pat of cfg.brand.banned_patterns) if (new RegExp(pat, "i").test(caption)) err(`banned link (${pat}): the band is not on Spotify`);
  if (!caption.toLowerCase().includes(cfg.brand.site_url)) err(`caption is missing the site line (${cfg.brand.site_url})`);
  if (post.ai_generated && !cfg.brand.ai_label_words.some((w) => caption.toLowerCase().includes(w))) err("AI-made content must be labelled in the caption");
  if (post.logo_position && !cfg.brand.logo_allowed_positions.includes(post.logo_position)) err(`logo position "${post.logo_position}" not allowed (use ${cfg.brand.logo_allowed_positions.join(", ")})`);
  if (wantsVertical(p) && Array.isArray(post.text_regions)) {
    const z = cfg.safe_zone_9x16;
    for (const r of post.text_regions) if (r.top_pct < z.top_pct || r.bottom_pct > 100 - z.bottom_pct) warn(`text at ${r.top_pct}-${r.bottom_pct}% sits under platform UI (keep within ${z.top_pct}-${100 - z.bottom_pct}%)`);
  }
  if (!caption.trim()) err("empty caption");
  return out;
}
const wantsVertical = (p) => [].concat(p.aspect || []).includes("9:16");

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const site = CONFIG.brand.site_url;
  const good = { platform: "instagram_reel", caption: `Faith, doubt, grace. Full song free: ${site}`, width: 1080, height: 1920, duration_s: 30, logo_position: "top-left" };
  ok("good reel passes", lint(good).length === 0);
  ok("wrong aspect is an error", lint({ ...good, width: 1920, height: 1080 }).some((x) => x.level === "ERROR" && /aspect/.test(x.msg)));
  ok("spotify link is an error", lint({ ...good, caption: good.caption + " https://open.spotify.com/x" }).some((x) => /Spotify/.test(x.msg)));
  ok("missing site line is an error", lint({ ...good, caption: "new riff" }).some((x) => /site line/.test(x.msg)));
  ok("unlabelled AI is an error", lint({ ...good, ai_generated: true }).some((x) => /AI-made/.test(x.msg)));
  ok("labelled AI passes", lint({ ...good, ai_generated: true, caption: good.caption + " (AI-generated visuals)" }).length === 0);
  ok("unverified limit is only a warning", lint({ ...good, duration_s: 999 }).every((x) => x.level === "WARN"));
  ok("bad logo position is an error", lint({ ...good, logo_position: "bottom-right" }).some((x) => /logo/.test(x.msg)));
  ok("text under UI warns", lint({ ...good, text_regions: [{ top_pct: 85, bottom_pct: 95 }] }).some((x) => x.level === "WARN"));
  ok("unknown platform is an error", lint({ platform: "myspace", caption: site })[0].level === "ERROR");
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main(argv) {
  if (argv.includes("--self-test")) return selfTest();
  const src = argv[0];
  if (!src) { console.error("usage: post-linter.mjs <post.json | -> | --self-test"); process.exit(2); }
  const data = JSON.parse(src === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(src, "utf8"));
  let errors = 0;
  for (const [i, post] of [].concat(data).entries()) {
    const res = lint(post);
    errors += res.filter((r) => r.level === "ERROR").length;
    console.log(`post ${i + 1} (${post.platform}): ${res.length ? "" : "OK"}`);
    for (const r of res) console.log(`  ${r.level.padEnd(5)} ${r.msg}`);
  }
  process.exit(errors ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
