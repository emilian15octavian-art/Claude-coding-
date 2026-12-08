#!/usr/bin/env node
// Beat timer: beat/bar timestamps and a 3-second hook beat sheet for cutting reels on the music.
//
//   node scripts/deterministic/social-tools/beat-timer.mjs --bpm 140 [--offset 0.32] [--duration 30] [--beats-per-bar 4] [--json]
//   node scripts/deterministic/social-tools/beat-timer.mjs --self-test
// --offset = time of the first downbeat in seconds (measure it once in the audio; ffmpeg/aubio can detect it).
import path from "node:path";
import { fileURLToPath } from "node:url";

export function beatGrid({ bpm, offset = 0, duration = 30, beatsPerBar = 4 }) {
  if (!(bpm > 20 && bpm < 400)) throw new Error("bpm must be between 20 and 400");
  if (!(duration > 0)) throw new Error("duration must be > 0");
  const spb = 60 / bpm;
  const beats = [];
  for (let i = 0, t = offset; t <= duration + 1e-9; i++, t = offset + i * spb) {
    beats.push({ n: i + 1, t: Math.round(t * 1000) / 1000, bar: Math.floor(i / beatsPerBar) + 1, downbeat: i % beatsPerBar === 0 });
  }
  return { bpm, secondsPerBeat: Math.round(spb * 1000) / 1000, secondsPerBar: Math.round(spb * beatsPerBar * 1000) / 1000, beats };
}

export function hookSheet(grid) {
  const first3 = grid.beats.filter((b) => b.t <= 3);
  const cuts = first3.filter((b) => b.downbeat || grid.secondsPerBeat >= 0.5).map((b) => b.t);
  return {
    window: "0-3 s",
    textOnFrame1: "hook text visible from frame 1, readable sound-off",
    cutsOnBeats: cuts,
    sceneChangeEveryBars: grid.secondsPerBar < 1.5 ? 2 : 1,
    // payoff lands inside the 3 s window: last downbeat at or before 3 s, else the last beat before 3 s
    payoffBy: first3.filter((b) => b.downbeat && b.t >= 1).at(-1)?.t ?? first3.at(-1)?.t ?? 0,
  };
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { if (c) console.log(`ok   ${l}`); else { fail++; console.error(`FAIL ${l}`); } };
  const g = beatGrid({ bpm: 120, offset: 0, duration: 4 });
  ok("120 bpm = 0.5 s per beat", g.secondsPerBeat === 0.5 && g.secondsPerBar === 2);
  ok("beats at 0,0.5,...,4", g.beats.length === 9 && g.beats[8].t === 4);
  ok("downbeats every 4", g.beats.filter((b) => b.downbeat).map((b) => b.t).join() === "0,2,4");
  const off = beatGrid({ bpm: 140, offset: 0.32, duration: 3 });
  ok("offset shifts grid", off.beats[0].t === 0.32 && Math.abs(off.beats[1].t - (0.32 + 60 / 140)) < 0.002);
  const sheet = hookSheet(g);
  ok("hook sheet cuts inside 3 s", sheet.cutsOnBeats.every((t) => t <= 3) && sheet.cutsOnBeats.length > 0);
  ok("payoff stays inside 3 s (140 bpm, offset 0.32)", hookSheet(beatGrid({ bpm: 140, offset: 0.32, duration: 15 })).payoffBy <= 3);
  let threw = false; try { beatGrid({ bpm: 5 }); } catch { threw = true; }
  ok("rejects silly bpm", threw);
  if (fail) process.exit(1);
  console.log("self-test passed");
}

function main(argv) {
  if (argv.includes("--self-test")) return selfTest();
  const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? Number(argv[i + 1]) : d; };
  const bpm = opt("--bpm", NaN);
  if (!bpm) { console.error("usage: beat-timer.mjs --bpm N [--offset S] [--duration S] [--beats-per-bar N] [--json] | --self-test"); process.exit(2); }
  const grid = beatGrid({ bpm, offset: opt("--offset", 0), duration: opt("--duration", 30), beatsPerBar: opt("--beats-per-bar", 4) });
  const sheet = hookSheet(grid);
  if (argv.includes("--json")) { console.log(JSON.stringify({ ...grid, hook: sheet }, null, 2)); return; }
  console.log(`${bpm} BPM · beat ${grid.secondsPerBeat}s · bar ${grid.secondsPerBar}s`);
  console.log(`Hook (0-3 s): cut on ${sheet.cutsOnBeats.join(", ")} s · payoff by ${sheet.payoffBy}s · scene change every ${sheet.sceneChangeEveryBars} bar(s)`);
  console.log(`Downbeats: ${grid.beats.filter((b) => b.downbeat).map((b) => b.t).join(", ")}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
