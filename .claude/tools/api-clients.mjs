#!/usr/bin/env node
// Keyless API clients (no account needed). curl-based so they work behind this environment's proxy and on CI.
//   node .claude/tools/api-clients.mjs musicbrainz "Bleeding Debts 316"
//   node .claude/tools/api-clients.mjs itunes|deezer|openverse|archive "<query>"
//   node .claude/tools/api-clients.mjs wikipedia "Christian_metal"
//   node .claude/tools/api-clients.mjs --self-test
// Respect each API's limits (see .claude/mother/API_REGISTRY.json); MusicBrainz allows 1 request/second.
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const UA = "bd316-brain/1.0 (+https://github.com/emilian15octavian-art/Claude-coding-)";
const q = encodeURIComponent;
export const ENDPOINTS = {
  musicbrainz: (s) => `https://musicbrainz.org/ws/2/artist?query=${q(`artist:"${s}"`)}&fmt=json&limit=5`,
  itunes: (s) => `https://itunes.apple.com/search?term=${q(s)}&entity=musicArtist&limit=5`,
  deezer: (s) => `https://api.deezer.com/search/artist?q=${q(s)}&limit=5`,
  wikipedia: (s) => `https://en.wikipedia.org/api/rest_v1/page/summary/${q(s.replace(/ /g, "_"))}`,
  openverse: (s) => `https://api.openverse.org/v1/images/?q=${q(s)}&page_size=5&license_type=commercial`,
  archive: (s) => `https://archive.org/advancedsearch.php?q=${q(s)}&fl[]=identifier&fl[]=title&fl[]=licenseurl&rows=5&output=json`,
};

export function getJson(url) {
  let out;
  try {
    out = execFileSync("curl", ["-sS", "--fail-with-body", "--max-time", "15", "-A", UA, "-H", "Accept: application/json", url], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    throw new Error(`request failed (${url.split("?")[0]}): ${String(e.stderr || e.message).trim().split("\n")[0]}`);
  }
  try { return JSON.parse(out); } catch { throw new Error(`not JSON from ${url.split("?")[0]}: ${out.slice(0, 120)}`); }
}

export const call = (api, query) => {
  if (!ENDPOINTS[api]) throw new Error(`unknown api "${api}" (have: ${Object.keys(ENDPOINTS).join(", ")})`);
  return getJson(ENDPOINTS[api](query));
};

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  ok("musicbrainz url encodes quotes", ENDPOINTS.musicbrainz('Bleeding Debts 316').includes("artist%3A%22Bleeding%20Debts%20316%22"));
  ok("wikipedia underscores", ENDPOINTS.wikipedia("Christian metal").endsWith("Christian_metal"));
  ok("all endpoints https", Object.values(ENDPOINTS).every((f) => f("x").startsWith("https://")));
  let threw = false; try { call("nope", "x"); } catch { threw = true; }
  ok("unknown api throws", threw);
  if (fail) process.exit(1);
  console.log("self-test passed");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [api, ...rest] = process.argv.slice(2);
  if (api === "--self-test") selfTest();
  else if (!api) { console.error("usage: api-clients.mjs <api> <query> | --self-test"); process.exit(2); }
  else {
    try { console.log(JSON.stringify(call(api, rest.join(" ")), null, 2)); }
    catch (e) { console.error(e.message); process.exit(1); }
  }
}
