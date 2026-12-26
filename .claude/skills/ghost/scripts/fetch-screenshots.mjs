#!/usr/bin/env node
// Part of Ghost Studio by Federico Vietti (github.com/effe-exe/ghost-studio), CC BY 4.0.
// Download App Store screenshots for competitor research, via the iTunes Search API.
// App Store web pages are unreliable to scrape; the API returns screenshot URLs directly.
//
// Usage: node fetch-screenshots.mjs <outDir> <app name> [<app name> ...] [--count 6] [--country us]
// Writes <outDir>/<slug>/ss1.jpg, ss2.jpg, ...

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  if (i === -1) return fallback;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const count = Number(flag("--count", 6));
const country = flag("--country", "us");
const [outDir, ...apps] = args;

if (!outDir || apps.length === 0) {
  console.error("Usage: node fetch-screenshots.mjs <outDir> <app> [<app> ...] [--count 6] [--country us]");
  process.exit(1);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

for (const app of apps) {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(app)}&entity=software&limit=1&country=${country}`;
  try {
    const res = await fetch(url);
    const { results = [] } = await res.json();
    const hit = results[0];
    if (!hit) {
      console.log(`${app}: no App Store match`);
      continue;
    }
    const shots = (hit.screenshotUrls ?? []).slice(0, count);
    const dir = join(outDir, slug(app));
    await mkdir(dir, { recursive: true });
    let saved = 0;
    for (const [i, shot] of shots.entries()) {
      const img = await fetch(shot);
      if (!img.ok) continue;
      await writeFile(join(dir, `ss${i + 1}.jpg`), Buffer.from(await img.arrayBuffer()));
      saved++;
    }
    console.log(`${app} -> "${hit.trackName}": ${saved} screenshots in ${dir}`);
  } catch (err) {
    console.log(`${app}: failed (${err.message})`);
  }
}
