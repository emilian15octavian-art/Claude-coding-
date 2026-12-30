#!/usr/bin/env node
// Part of Ghost Studio by Federico Vietti (github.com/effe-exe/ghost-studio), CC BY 4.0.
// Copy a project to a clean folder for deployment. Netlify rejects uploads that contain
// .git (including a worktree's .git file), so deploy from a copy without it.
//
// Usage: node deploy-copy.mjs <projectDir> <outDir>
// Excludes .git, node_modules, dist and .netlify. Replaces <outDir> if it exists.

import { cp, rm } from "node:fs/promises";
import { basename } from "node:path";

const [src, out] = process.argv.slice(2);
if (!src || !out) {
  console.error("Usage: node deploy-copy.mjs <projectDir> <outDir>");
  process.exit(1);
}

const SKIP = new Set([".git", "node_modules", "dist", ".netlify"]);

await rm(out, { recursive: true, force: true });
await cp(src, out, {
  recursive: true,
  filter: (path) => !SKIP.has(basename(path)),
});
console.log(`Clean copy ready: ${out}`);
console.log("Run the Netlify deploy command from inside that folder.");
