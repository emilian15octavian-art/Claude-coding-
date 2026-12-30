#!/usr/bin/env node
// Part of Ghost Studio by Federico Vietti (github.com/effe-exe/ghost-studio), CC BY 4.0.
// Search the ui-catalogue reference library (github.com/effe-exe/ui-catalogue) (designs, app screens, apps) and optionally
// copy the matches into a project folder with a CREDITS.md.
//
// Usage:
//   node find-refs.mjs designs [words...] [--tag T]... [--section S] [--category C] [--type image|video]
//   node find-refs.mjs screens [words...] [--app NAME]
//   node find-refs.mjs apps    [words...] [--platform mobile|web]
// Common: [--limit 12] [--copy <dir>] [--catalogue <path>]
//
// Words match title, description, tags and category (designs), captions (screens) or
// name and screen topics (apps), case-insensitive; every word must match.
// The catalogue is found via --catalogue, $UI_CATALOGUE, or the repo this script sits in.
// With no local copy, the indexes stream from GitHub (screens ~17 MB, designs ~6 MB per
// search), and media missing locally is always downloaded from GitHub.

import { createReadStream, existsSync } from "node:fs";
import { copyFile, mkdir, writeFile, appendFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAW = "https://raw.githubusercontent.com/effe-exe/ui-catalogue/main/";

const args = process.argv.slice(2);
const opts = { tag: [] };
const words = [];
const mode = args.shift();
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) { words.push(a.toLowerCase()); continue; }
  const key = a.slice(2), value = args[++i];
  if (key === "tag") opts.tag.push(value); else opts[key] = value;
}
if (!["designs", "screens", "apps"].includes(mode)) {
  console.error("Usage: find-refs.mjs designs|screens|apps [words...] [--tag T] [--section S] [--category C] [--type image|video] [--app NAME] [--platform mobile|web] [--limit 12] [--copy dir] [--catalogue path]");
  process.exit(1);
}
const limit = Number(opts.limit ?? 12);

const here = dirname(fileURLToPath(import.meta.url));
const root = [opts.catalogue, process.env.UI_CATALOGUE, resolve(here, "../../../..")]
  .filter(Boolean).map((p) => resolve(p))
  .find((p) => existsSync(join(p, "data", "designs.jsonl")));
let input;
if (root) input = createReadStream(join(root, "data", `${mode}.jsonl`));
else {
  const res = await fetch(`${RAW}data/${mode}.jsonl`).catch((err) => ({ ok: false, status: err.message }));
  if (!res.ok) {
    console.error(`No local ui-catalogue and GitHub fetch failed (${res.status}). Clone it and pass --catalogue <path> or set UI_CATALOGUE.`);
    process.exit(1);
  }
  input = Readable.fromWeb(res.body);
}

const has = (text, w) => text.toLowerCase().includes(w);
const tests = {
  designs: (d) => {
    const text = [d.title, d.description, d.category, ...d.tags].join(" ");
    return words.every((w) => has(text, w))
      && opts.tag.every((t) => d.tags.some((x) => x.toLowerCase() === t.toLowerCase()))
      && (!opts.section || has(d.section, opts.section.toLowerCase()))
      && (!opts.category || has(d.category ?? "", opts.category.toLowerCase()))
      && (!opts.type || d.type === opts.type);
  },
  screens: (s) => words.every((w) => has(s.caption, w)) && (!opts.app || has(s.app, opts.app.toLowerCase())),
  apps: (a) => words.every((w) => has([a.name, ...a.screen_topics].join(" "), w))
    && (!opts.platform || a.platform === opts.platform),
};

const hits = [];
const lines = createInterface({ input });
for await (const line of lines) {
  const rec = JSON.parse(line);
  if (tests[mode](rec)) hits.push(rec);
  if (hits.length >= limit) break;
}
input.destroy();

const fileOf = (r) => mode === "designs" ? (r.media.poster ?? r.media.file) : mode === "screens" ? r.file : r.screens[0]?.file;
for (const r of hits) {
  if (mode === "designs") console.log(`${r.title} | ${r.section} / ${r.category ?? "-"} | ${r.creator?.name ?? "unknown"} | ${r.source_url ?? r.creator?.url ?? "-"}\n  ${fileOf(r)}`);
  if (mode === "screens") console.log(`${r.app} #${r.position}: ${r.caption}\n  ${r.file}`);
  if (mode === "apps") console.log(`${r.name} (${r.platform}, ${r.screen_count} screens) topics: ${r.screen_topics.join(", ")}\n  find-refs.mjs screens --app "${r.name}"`);
}
console.log(`${hits.length} match(es)${hits.length === limit ? ` (limit ${limit}, raise with --limit)` : ""}`);

if (opts.copy && hits.length) {
  await mkdir(opts.copy, { recursive: true });
  const credits = join(opts.copy, "CREDITS.md");
  if (!existsSync(credits)) await writeFile(credits, "# Reference credits\n\nFrom ui-catalogue. Every design belongs to its creator; app screens belong to the company that makes the app.\n\n");
  for (const r of hits) {
    const rel = fileOf(r);
    if (!rel) continue;
    const name = mode === "designs" ? `${r.slug}-${basename(rel)}` : `${r.app.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${String(r.position).padStart(3, "0")}-${basename(rel)}`;
    const out = join(opts.copy, name);
    const local = root && join(root, rel);
    if (local && existsSync(local)) await copyFile(local, out);
    else {
      const res = await fetch(RAW + rel);
      if (!res.ok) { console.log(`skip ${rel}: HTTP ${res.status}`); continue; }
      await writeFile(out, Buffer.from(await res.arrayBuffer()));
    }
    const credit = mode === "designs"
      ? `- \`${name}\`: ${r.title}, by ${r.creator?.name ?? "unknown"}${r.source_url ? ` (${r.source_url})` : r.creator?.url ? ` (${r.creator.url})` : ""}`
      : `- \`${name}\`: ${r.app ?? r.name}, screen ${r.position ?? 1}. © ${r.app ?? r.name}`;
    await appendFile(credits, credit + "\n");
  }
  console.log(`copied to ${opts.copy} (credits in CREDITS.md)`);
}
