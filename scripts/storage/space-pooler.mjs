#!/usr/bin/env node
// Free-space pooler: report free space across the local disk, the Git repo and every rclone remote the owner configured;
// archive large cold files (masters, long takes) to the remote with the most free space and record where they went.
//
//   node scripts/storage/space-pooler.mjs --status
//   node scripts/storage/space-pooler.mjs --scout                       # free tiers + rclone setup commands
//   node scripts/storage/space-pooler.mjs --archive <file> [--remote name] [--dry-run]
//   node scripts/storage/space-pooler.mjs --self-test
//
// Archiving COPIES the file and verifies its size and SHA-256 on the remote; the local original is never deleted here.
// Manifest: data/soundbank-manifest.json. Needs rclone (https://rclone.org/install/) with remotes set up by the owner.
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const MANIFEST = path.join(ROOT, "data/soundbank-manifest.json");
const PROVIDERS = JSON.parse(fs.readFileSync(path.join(HERE, "providers.json"), "utf8"));
const ARCHIVE_DIR = "bd316-archive";
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const fmt = (b) => (b == null ? "unknown" : b >= 1 << 30 ? `${(b / (1 << 30)).toFixed(2)} GB` : `${(b / (1 << 20)).toFixed(1)} MB`);

const hasRclone = () => spawnSync("rclone", ["version"]).status === 0;
const rclone = (args, timeout = 120_000) => execFileSync("rclone", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout });

export function pickRemote(abouts, needBytes, preferred) {
  const usable = abouts.filter((a) => a.free != null && a.free > needBytes * 1.1); // keep a 10% margin
  if (preferred) return usable.find((a) => a.remote === preferred) || null;
  return usable.sort((a, b) => b.free - a.free)[0] || null;
}

function remotes() {
  if (!hasRclone()) return { installed: false, list: [] };
  const names = rclone(["listremotes"]).split("\n").map((s) => s.trim().replace(/:$/, "")).filter(Boolean);
  const list = names.map((remote) => {
    try { const j = JSON.parse(rclone(["about", `${remote}:`, "--json"], 60_000)); return { remote, free: j.free ?? null, used: j.used ?? null, total: j.total ?? null }; }
    catch (e) { return { remote, free: null, error: String(e.stderr || e.message).trim().split("\n")[0] }; } // e.g. backend has no quota API
  });
  return { installed: true, list };
}

function status() {
  const d = fs.statfsSync(ROOT);
  let git = null;
  try { git = Number(execFileSync("git", ["-C", ROOT, "count-objects", "-v"], { encoding: "utf8" }).match(/^size-pack: (\d+)/m)[1]) * 1024; } catch { git = null; } // not a git checkout
  const r = remotes();
  const out = {
    checked: new Date().toISOString(),
    local: { free: d.bavail * d.bsize, total: d.blocks * d.bsize },
    git_pack: git,
    rclone: r.installed ? r.list : "rclone not installed (https://rclone.org/install/), no cloud remotes to pool yet",
    cloudflare_free_caps: Object.fromEntries(Object.entries(PROVIDERS.cloudflare).map(([k, v]) => [k, v.free])),
    pool_free: r.list.reduce((n, x) => n + (x.free || 0), 0),
  };
  return out;
}

const sha256 = (f) => new Promise((res, rej) => { const h = crypto.createHash("sha256"); fs.createReadStream(f).on("data", (c) => h.update(c)).on("end", () => res(h.digest("hex"))).on("error", rej); });

async function archive(file, dry) {
  if (!fs.existsSync(file)) throw new Error(`no such file: ${file}`);
  const size = fs.statSync(file).size;
  if (!hasRclone()) throw new Error("rclone not installed: install it and configure a remote (see --scout)");
  const target = pickRemote(remotes().list, size, opt("--remote"));
  if (!target) throw new Error(`no configured remote has ${fmt(size * 1.1)} free${opt("--remote") ? ` (asked for ${opt("--remote")})` : ""}`);
  const hash = await sha256(file);
  const dest = `${target.remote}:${ARCHIVE_DIR}/${hash.slice(0, 2)}/${hash}${path.extname(file).toLowerCase()}`;
  console.log(`${dry ? "would copy" : "copying"} ${file} (${fmt(size)}) -> ${dest} (remote free ${fmt(target.free)})`);
  if (dry) return;
  rclone(["copyto", file, dest], 6 * 3600 * 1000);
  const listed = JSON.parse(rclone(["lsjson", dest, "--hash"]))[0];
  if (!listed || listed.Size !== size) throw new Error(`verification failed: remote size ${listed?.Size} != ${size}`);
  const remoteHash = listed.Hashes?.sha256 || listed.Hashes?.SHA256;
  if (remoteHash && remoteHash !== hash) throw new Error("verification failed: SHA-256 mismatch on remote");
  const m = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : { files: {} };
  m.files[hash] = { name: path.basename(file), size, sha256: hash, uri: dest, verified: remoteHash ? "sha256" : "size", archived: new Date().toISOString(), local_original: path.resolve(file).startsWith(ROOT + path.sep) ? path.relative(ROOT, path.resolve(file)) : path.resolve(file) };
  fs.mkdirSync(path.dirname(MANIFEST), { recursive: true });
  fs.writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + "\n");
  console.log(`archived and verified (${m.files[hash].verified}); manifest updated. Local original kept.`);
}

function scout() {
  console.log("Free storage tiers (checked 2026-12-04; re-check items marked 'verify'):");
  for (const r of PROVIDERS.remotes) console.log(`- ${r.name}: ${r.free_gb ?? "unmetered"} GB free [${r.status}] for ${r.use}\n    setup: ${r.rclone}\n    source: ${r.source}`);
  console.log(`\nPool them as one remote: ${PROVIDERS.combine_example}`);
  console.log("Keys go in rclone's own config (rclone config), never in this repo.");
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const abouts = [{ remote: "r2", free: 9e9 }, { remote: "b2", free: 5e9 }, { remote: "drive", free: null }];
  ok("picks most free", pickRemote(abouts, 1e9).remote === "r2");
  ok("respects 10% margin", pickRemote(abouts, 8.5e9) === null);
  ok("honours preferred remote", pickRemote(abouts, 1e9, "b2").remote === "b2");
  ok("preferred without room -> null", pickRemote(abouts, 6e9, "b2") === null);
  ok("ignores remotes without quota info", pickRemote([{ remote: "drive", free: null }], 1) === null);
  ok("providers file has sources", PROVIDERS.remotes.every((r) => r.source.startsWith("https://")));
  ok("no secrets in providers", !/[A-Za-z0-9]{32,}/.test(JSON.stringify(PROVIDERS)));
  const s = status();
  ok("status reports local disk", s.local.total > 0 && s.local.free >= 0);
  if (fail) process.exit(1);
  console.log("self-test passed");
}

async function main() {
  if (argv.includes("--self-test")) return selfTest();
  if (argv.includes("--scout")) return scout();
  const file = opt("--archive");
  if (file) return archive(file, argv.includes("--dry-run"));
  const s = status();
  console.log(`local disk: ${fmt(s.local.free)} free of ${fmt(s.local.total)} · git pack: ${fmt(s.git_pack)}`);
  if (Array.isArray(s.rclone)) for (const r of s.rclone) console.log(`remote ${r.remote}: ${fmt(r.free)} free${r.error ? ` (${r.error})` : ""}`);
  else console.log(s.rclone);
  console.log(`cloud pool free: ${fmt(s.pool_free)} · Cloudflare free caps: R2 ${s.cloudflare_free_caps.r2.split(";")[0]}, D1 ${s.cloudflare_free_caps.d1.split(",")[0]}, KV ${s.cloudflare_free_caps.kv.split(",")[0]}`);
  if (argv.includes("--json")) console.log(JSON.stringify(s, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
