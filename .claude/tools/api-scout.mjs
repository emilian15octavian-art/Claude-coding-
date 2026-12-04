#!/usr/bin/env node
// API scout: discover free/public APIs useful for music promotion, analytics, audio and model failover; health-probe the
// curated ones; write .claude/mother/API_REGISTRY.json. Keys are only checked for presence (env vars), never printed.
//
//   node .claude/tools/api-scout.mjs              # discover + probe + write registry
//   node .claude/tools/api-scout.mjs --no-probe   # discover only
//   node .claude/tools/api-scout.mjs --self-test
//
// Sources: .claude/tools/api-catalog.json (curated official endpoints, probed) and the public-apis/public-apis README
// (MIT; documentation links only, so its entries are recorded as `listed`, not probed). Uses curl (proxy-aware).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BRAIN = path.resolve(HERE, "..");
const CATALOG = path.join(HERE, "api-catalog.json");
const REGISTRY = path.join(BRAIN, "mother/API_REGISTRY.json");
const UA = "bd316-brain-api-scout/1.0 (+https://github.com/emilian15octavian-art/Claude-coding-)";
const CATEGORIES = ["Music", "Machine Learning", "Text Analysis", "Video", "Photography", "Social", "Open Data", "Art & Design"];
const AUTH = { no: "none", apikey: "free_api_key", oauth: "oauth", "user-agent": "none", "x-mashape-key": "free_api_key" };

export function parsePublicApis(markdown, categories = CATEGORIES) {
  const out = [];
  let cat = null;
  for (const line of markdown.split("\n")) {
    const h = line.match(/^### (.+?)\s*$/);
    if (h) { cat = h[1].trim(); continue; }
    if (!cat || !categories.includes(cat) || !line.startsWith("| [")) continue;
    const cells = line.split("|").map((c) => c.trim());
    const m = cells[1].match(/^\[(.+?)\]\((https?:\/\/[^)]+)\)$/);
    if (!m) continue;
    const auth = cells[3].replace(/`/g, "").toLowerCase();
    out.push({ name: m[1], docs: m[2], description: cells[2], category: cat, auth_type: AUTH[auth] || auth || "unknown", https: cells[4] === "Yes", source: "public-apis" });
  }
  return out;
}

export function classify(code) {
  if (code === 0) return "blocked_here"; // proxy/network refused in this environment: not evidence the API is down
  if (code >= 200 && code < 400) return "ok";
  if (code === 401 || code === 403) return "needs_key";
  if (code === 429) return "rate_limited";
  return "error";
}

function probe(url, header) {
  const argv = ["-s", "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "12", "-A", UA];
  if (header) argv.push("-H", header);
  argv.push(url);
  try { return Number(execFileSync("curl", argv, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()) || 0; }
  catch (e) { return Number(String(e.stdout || "").trim()) || 0; }
}

export function probeEntry(api, env = process.env, doProbe = true) {
  const base = { name: api.name, base_url: api.base_url, auth_type: api.auth_type, free_tier_limits: api.free_tier_limits, use_case: api.use_case, docs: api.docs, signup: api.signup, key_env: api.key_env, source: "catalog" };
  if (api.auth_type === "oauth") return { ...base, health_status: "oauth_setup" };
  const hasKey = api.key_env ? Boolean(env[api.key_env]) : false;
  if (api.auth_type === "free_api_key" && !hasKey && (api.probe || "").includes("${")) return { ...base, health_status: "needs_key" };
  if (!doProbe || !api.probe) return { ...base, health_status: hasKey ? "key_present_unprobed" : (api.auth_type === "none" ? "unprobed" : "needs_key") };
  const url = api.probe.replace(/\$\{(\w+)\}/g, (_, k) => encodeURIComponent(env[k] || ""));
  const header = hasKey && api.key_header ? `${api.key_header.split(":")[0]}: ${api.key_header.split(":")[1].trim()} ${env[api.key_env]}` : undefined;
  const code = probe(url, header);
  let status = classify(code);
  if (api.auth_type === "free_api_key" && !hasKey && status === "ok") status = "needs_key"; // public listing works, real calls need a key
  return { ...base, health_status: status, http: code, checked: new Date().toISOString() };
}

function loadPublicApis() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "public-apis-"));
  try {
    execFileSync("git", ["clone", "-q", "--depth", "1", "https://github.com/public-apis/public-apis.git", dir], { stdio: ["ignore", "ignore", "pipe"], timeout: 180_000 });
    return parsePublicApis(fs.readFileSync(path.join(dir, "README.md"), "utf8"));
  } catch (e) {
    console.error(`public-apis unavailable: ${String(e.stderr || e.message).split("\n")[0]}`);
    return [];
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function main(argv) {
  if (argv.includes("--self-test")) return selfTest();
  const doProbe = !argv.includes("--no-probe");
  const catalog = JSON.parse(fs.readFileSync(CATALOG, "utf8")).apis;
  const curated = catalog.map((a) => probeEntry(a, process.env, doProbe));
  const listed = loadPublicApis().filter((l) => !curated.some((c) => c.name.toLowerCase() === l.name.toLowerCase()))
    .map((l) => ({ ...l, health_status: "listed" }));
  const registry = {
    generated: new Date().toISOString(),
    note: "health_status: ok | needs_key | oauth_setup | rate_limited | error | blocked_here (this environment's network refused it; probe from GitHub Actions) | listed (public-apis docs link, not probed). Limits marked 'verify' need checking in the docs.",
    summary: Object.fromEntries(Object.entries([...curated, ...listed].reduce((m, a) => (m[a.health_status] = (m[a.health_status] || 0) + 1, m), {}))),
    apis: [...curated, ...listed],
  };
  fs.writeFileSync(REGISTRY, JSON.stringify(registry, null, 2) + "\n");
  for (const c of curated) console.log(`${c.health_status.padEnd(14)} ${c.name}${c.http !== undefined ? ` (HTTP ${c.http})` : ""}`);
  console.log(`listed from public-apis (${CATEGORIES.join(", ")}): ${listed.length}`);
  console.log(`summary: ${JSON.stringify(registry.summary)}`);
}

function selfTest() {
  let fail = 0;
  const ok = (label, cond) => { if (cond) console.log(`ok   ${label}`); else { fail++; console.error(`FAIL ${label}`); } };
  const md = "### Music\nAPI | Description | Auth | HTTPS | CORS |\n|:---|:---|:---|:---|:---|\n| [Deezer](https://developers.deezer.com/api) | Music | `OAuth` | Yes | Unknown |\n| [Bandsintown](https://x.io/b) | Events | No | Yes | Unknown |\n### Animals\n| [Cats](https://c.io) | Cats | No | Yes | No |\n";
  const rows = parsePublicApis(md);
  ok("parses only wanted categories", rows.length === 2 && rows.every((r) => r.category === "Music"));
  ok("maps auth", rows[0].auth_type === "oauth" && rows[1].auth_type === "none");
  ok("0 means blocked here, not down", classify(0) === "blocked_here");
  ok("401 means needs key", classify(401) === "needs_key");
  ok("429 rate limited", classify(429) === "rate_limited");
  const keyApi = { name: "K", auth_type: "free_api_key", key_env: "K_KEY", probe: "https://k.io/?key=${K_KEY}" };
  ok("missing key -> needs_key without probing", probeEntry(keyApi, {}, true).health_status === "needs_key");
  ok("oauth -> oauth_setup", probeEntry({ name: "O", auth_type: "oauth" }, {}, true).health_status === "oauth_setup");
  const withKey = probeEntry(keyApi, { K_KEY: "secret123" }, false);
  ok("key value never stored", !JSON.stringify(withKey).includes("secret123"));
  if (fail) process.exit(1);
  console.log("self-test passed");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
