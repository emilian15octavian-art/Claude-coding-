#!/usr/bin/env node
// Zero-token space reclaimer: audit disk use, find duplicate media (SHA-256), plan web/social variants, clean safely.
//
//   node scripts/storage/reclaim-space.mjs                 # = --dry-run: report only, changes nothing
//   node scripts/storage/reclaim-space.mjs --apply         # expired tmp dirs (>48 h idle) + regenerable build output + git housekeeping
//   node scripts/storage/reclaim-space.mjs --apply --dedupe     # also remove duplicate UNTRACKED media copies (manifest kept)
//   node scripts/storage/reclaim-space.mjs --apply --variants   # also write WebP / MP3 / 9:16 variants into .cache/media-variants/
//   node scripts/storage/reclaim-space.mjs --apply --staging    # also delete idle (>48 h) .claude/staging/* scratch
//   node scripts/storage/reclaim-space.mjs --self-test
//
// Never touched: tracked files (Git already stores identical content once), .env*, masters (.wav/.flac/.aif/.aiff),
// node_modules (unless --node-modules), anything modified in the last 48 h. Report: .claude/logs/storage-report.json
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const argv = new Set(process.argv.slice(2));
const APPLY = argv.has("--apply");
const HOURS_48 = 48 * 3600 * 1000;
const MEDIA = /\.(wav|flac|aiff?|mp3|m4a|aac|ogg|mp4|mov|webm|mkv|png|jpe?g|webp|avif|gif)$/i;
const MASTER = /\.(wav|flac|aiff?)$/i;
const SKIP_DIRS = new Set([".git", "node_modules", ".cache"]);
const REGENERABLE = ["dist", "dist-examples", ".astro", ".lighthouseci", "reports", ".wrangler"];
// Only our own temp folders and old *.log files. Never the Claude Code CLI's runtime files (.pid, preload, command, prompts).
const TMP_PREFIX = /^(skill-hunt-|hunt-test-|gate-|mother-|hone-|public-apis-|reclaim-test-)|^claude-.*\.log$/;
const MANIFEST = path.join(ROOT, "data/media-manifest.json");
const REPORT = path.join(ROOT, ".claude/logs/storage-report.json");

export const fmt = (b) => (b >= 1 << 30 ? `${(b / (1 << 30)).toFixed(2)} GB` : b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export function walk(dir, skip = SKIP_DIRS) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (e.code === "EACCES" || e.code === "ENOENT") return out; throw e; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) { if (!skip.has(e.name)) out.push(...walk(p, skip)); }
    else if (e.isFile()) out.push(p);
  }
  return out;
}

export function dirStats(dir) {
  let bytes = 0, newest = 0, files = 0;
  for (const f of walk(dir, new Set())) {
    const s = fs.statSync(f, { throwIfNoEntry: false });
    if (!s) continue;
    bytes += s.size; files++; newest = Math.max(newest, s.mtimeMs);
  }
  return { bytes, newest, files };
}

const sha256 = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");

export function duplicateGroups(files) {
  const bySize = new Map();
  for (const f of files) { const s = fs.statSync(f).size; if (s > 0) (bySize.get(s) || bySize.set(s, []).get(s)).push(f); }
  const groups = [];
  for (const [size, list] of bySize) {
    if (list.length < 2) continue;
    const byHash = new Map();
    for (const f of list) { const h = sha256(f); (byHash.get(h) || byHash.set(h, []).get(h)).push(f); }
    for (const [hash, same] of byHash) if (same.length > 1) groups.push({ hash, size, files: same.sort() });
  }
  return groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1));
}

function tracked() {
  try { return new Set(execFileSync("git", ["-C", ROOT, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 << 20 }).split("\0").filter(Boolean).map((f) => path.join(ROOT, f))); }
  catch { return new Set(); } // not a git checkout: treat nothing as tracked, and --dedupe still skips masters
}

export function variantPlan(file) {
  const ext = path.extname(file).toLowerCase();
  const size = fs.statSync(file).size;
  if (/\.(png|jpe?g)$/.test(ext) && size > 300 * 1024) return { kind: "image", out: ".webp", args: (i, o) => ["-y", "-loglevel", "error", "-i", i, "-vf", "scale='min(2048,iw)':-2", "-quality", "80", o] };
  if (MASTER.test(ext)) return { kind: "audio-preview", out: ".mp3", args: (i, o) => ["-y", "-loglevel", "error", "-i", i, "-af", "loudnorm=I=-14:TP=-1:LRA=11", "-codec:a", "libmp3lame", "-b:a", "192k", o] };
  if (/\.(mp4|mov|mkv|webm)$/.test(ext) && size > 20 * 1024 * 1024) return { kind: "vertical-clip", out: ".9x16.mp4", args: (i, o) => ["-y", "-loglevel", "error", "-i", i, "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920", "-c:v", "libx264", "-crf", "28", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", o] };
  return null;
}

function gitSize() {
  try {
    const out = execFileSync("git", ["-C", ROOT, "count-objects", "-v"], { encoding: "utf8" });
    const kb = (k) => Number(out.match(new RegExp(`^${k}: (\\d+)`, "m"))?.[1] || 0) * 1024;
    return { loose: kb("size"), pack: kb("size-pack"), garbage: kb("size-garbage") };
  } catch { return null; } // not a git checkout
}

function main() {
  if (argv.has("--self-test")) return selfTest();
  const report = { generated: new Date().toISOString(), mode: APPLY ? "apply" : "dry-run", freed: 0, actions: [] };
  const act = (what, bytes, fn) => { report.actions.push({ what, bytes, done: APPLY && !!fn }); if (APPLY && fn) { fn(); report.freed += bytes; } };

  // 1. audit
  const top = fs.readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name !== ".git")
    .map((e) => ({ dir: e.name, ...dirStats(path.join(ROOT, e.name)) })).sort((a, b) => b.bytes - a.bytes);
  report.audit = { git: gitSize(), dirs: top.map(({ dir, bytes, files }) => ({ dir, bytes, files })) };
  const disk = fs.statfsSync(ROOT);
  report.disk = { free: disk.bavail * disk.bsize, total: disk.blocks * disk.bsize };

  // 2. regenerable build output
  for (const d of REGENERABLE) {
    const p = path.join(ROOT, d);
    if (fs.existsSync(p)) { const s = dirStats(p); act(`delete regenerable ${d}/`, s.bytes, () => fs.rmSync(p, { recursive: true, force: true })); }
  }
  if (argv.has("--node-modules") && fs.existsSync(path.join(ROOT, "node_modules"))) {
    const s = dirStats(path.join(ROOT, "node_modules"));
    act("delete node_modules/ (restore with npm ci)", s.bytes, () => fs.rmSync(path.join(ROOT, "node_modules"), { recursive: true, force: true }));
  }

  // 3. expired tmp scratch (newest file inside older than 48 h)
  for (const base of [...new Set([os.tmpdir(), "/tmp"])]) {
    let names = [];
    try { names = fs.readdirSync(base); } catch (e) { if (e.code !== "ENOENT") throw e; }
    for (const n of names.filter((x) => TMP_PREFIX.test(x))) {
      const p = path.join(base, n);
      const st = fs.lstatSync(p, { throwIfNoEntry: false });
      if (!st || st.isSymbolicLink()) continue;
      const s = st.isDirectory() ? dirStats(p) : { bytes: st.size, newest: st.mtimeMs };
      if (Date.now() - Math.max(s.newest, st.mtimeMs) < HOURS_48) { report.actions.push({ what: `keep ${p} (active in last 48 h)`, bytes: s.bytes, done: false }); continue; }
      act(`delete expired tmp ${p}`, s.bytes, () => fs.rmSync(p, { recursive: true, force: true }));
    }
  }

  // 3b. staging scratch (.claude/staging, git-ignored): opt-in, idle > 48 h, re-creatable (clones, venvs, fetched text)
  const staging = path.join(ROOT, ".claude/staging");
  if (fs.existsSync(staging)) for (const n of fs.readdirSync(staging)) {
    const p = path.join(staging, n);
    if (!fs.statSync(p).isDirectory()) continue;
    const s = dirStats(p);
    if (Date.now() - s.newest < HOURS_48) { report.actions.push({ what: `keep .claude/staging/${n}/ (active in last 48 h)`, bytes: s.bytes, done: false }); continue; }
    act(`delete idle staging .claude/staging/${n}/ (re-creatable)`, s.bytes, argv.has("--staging") ? () => fs.rmSync(p, { recursive: true, force: true }) : null);
  }

  // 4. git housekeeping
  const g = report.audit.git;
  if (g) act(`git worktree prune + gc --auto (garbage ${fmt(g.garbage)}, loose ${fmt(g.loose)})`, g.garbage, () => {
    execFileSync("git", ["-C", ROOT, "worktree", "prune"]);
    execFileSync("git", ["-C", ROOT, "gc", "--auto", "--quiet"]);
  });

  // 5. duplicate media
  const media = walk(ROOT).filter((f) => MEDIA.test(f));
  const isTracked = tracked();
  const groups = duplicateGroups(media);
  const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : { duplicates: {} };
  report.duplicates = groups.map((gr) => ({ sha256: gr.hash, size: gr.size, files: gr.files.map((f) => path.relative(ROOT, f)) }));
  for (const gr of groups) {
    const keep = gr.files.find((f) => isTracked.has(f)) || gr.files[0];
    for (const f of gr.files.filter((x) => x !== keep)) {
      const rel = path.relative(ROOT, f);
      if (isTracked.has(f)) { report.actions.push({ what: `duplicate (tracked, Git stores it once: 0 repo bytes) ${rel} = ${path.relative(ROOT, keep)}`, bytes: 0, done: false }); continue; }
      if (MASTER.test(f)) { report.actions.push({ what: `duplicate master kept (never auto-deleted) ${rel}`, bytes: 0, done: false }); continue; }
      act(`dedupe untracked copy ${rel} -> ${path.relative(ROOT, keep)}`, gr.size, argv.has("--dedupe") ? () => {
        manifest.duplicates[rel] = { sameAs: path.relative(ROOT, keep), sha256: gr.hash, size: gr.size, removed: new Date().toISOString() };
        fs.rmSync(f);
      } : null);
    }
  }
  if (APPLY && argv.has("--dedupe")) { fs.mkdirSync(path.dirname(MANIFEST), { recursive: true }); fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + "\n"); }

  // 6. delivery variants
  const ff = spawnSync("ffmpeg", ["-version"]).status === 0;
  report.variants = [];
  for (const f of media) {
    const plan = variantPlan(f);
    if (!plan) continue;
    const out = path.join(ROOT, ".cache/media-variants", path.relative(ROOT, f).replace(/\.[^.]+$/, plan.out));
    if (fs.existsSync(out)) continue;
    const entry = { source: path.relative(ROOT, f), kind: plan.kind, out: path.relative(ROOT, out), sourceBytes: fs.statSync(f).size };
    if (APPLY && argv.has("--variants")) {
      if (!ff) { entry.error = "ffmpeg not installed"; } else {
        fs.mkdirSync(path.dirname(out), { recursive: true });
        const r = spawnSync("ffmpeg", plan.args(f, out), { encoding: "utf8" });
        if (r.status === 0) entry.outBytes = fs.statSync(out).size; else entry.error = r.stderr.trim().split("\n").pop();
      }
    }
    report.variants.push(entry);
  }

  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + "\n");
  const reclaimable = report.actions.filter((a) => a.bytes && !a.what.startsWith("keep") && !a.done).reduce((n, a) => n + a.bytes, 0);
  const flagged = (w) => report.actions.filter((a) => a.what.includes(w) && !a.done).reduce((n, a) => n + a.bytes, 0);
  console.log(`mode: ${report.mode} · disk free ${fmt(report.disk.free)} of ${fmt(report.disk.total)} · git pack ${g ? fmt(g.pack) : "n/a"}`);
  console.log(`largest dirs: ${top.slice(0, 5).map((d) => `${d.dir} ${fmt(d.bytes)}`).join(", ")}`);
  console.log(`media files: ${media.length} · duplicate groups: ${groups.length} · variant candidates: ${report.variants.length}${ff ? "" : " (ffmpeg missing)"}`);
  for (const a of report.actions) console.log(`  ${a.done ? "DONE " : APPLY ? "skip " : "plan "} ${a.what}${a.bytes ? ` (${fmt(a.bytes)})` : ""}`);
  console.log(APPLY ? `freed: ${fmt(report.freed)}` : `reclaimable: ${fmt(reclaimable)} total (of which --staging ${fmt(flagged("idle staging"))}, --dedupe ${fmt(flagged("dedupe untracked"))}); report: ${path.relative(ROOT, REPORT)}`);
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "reclaim-test-"));
  const w = (n, c) => { fs.mkdirSync(path.dirname(path.join(t, n)), { recursive: true }); fs.writeFileSync(path.join(t, n), c); return path.join(t, n); };
  const a = w("a/riff.mp3", "same-bytes"), b = w("b/riff-copy.mp3", "same-bytes"), c = w("c/other.mp3", "diff-bytes");
  w("node_modules/x/riff.mp3", "same-bytes");
  const files = walk(t).filter((f) => MEDIA.test(f));
  ok("walk skips node_modules", !files.some((f) => f.includes("node_modules")));
  const g = duplicateGroups(files);
  ok("finds exact duplicates only", g.length === 1 && g[0].files.length === 2 && g[0].files.includes(a) && g[0].files.includes(b) && !g[0].files.includes(c));
  ok("same size, different bytes not duplicates", duplicateGroups([c, w("d/other2.mp3", "diff-byteZ")]).length === 0);
  ok("master gets audio preview plan", variantPlan(w("m/stem.wav", "x")).kind === "audio-preview");
  ok("small image gets no plan", variantPlan(w("i/small.png", "x")) === null);
  ok("format", fmt(1536) === "2 KB" && fmt(5 * 1048576) === "5.0 MB" && fmt(3 * 1073741824) === "3.00 GB");
  const s = dirStats(t);
  ok("dirStats counts all files incl. node_modules and newest mtime", s.files === 7 && Date.now() - s.newest < 60_000);
  fs.rmSync(t, { recursive: true, force: true });
  if (fail) process.exit(1);
  console.log("self-test passed");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
