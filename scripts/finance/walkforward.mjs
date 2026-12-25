#!/usr/bin/env node
// Walk-forward gate: cut a result into 10 periods in time order; a strategy must do well in at least 9 of them.
//   node scripts/finance/walkforward.mjs [data/finance/prices.json]   |   --self-test
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { STRATEGIES, buyAndHold, checkRows, simulate, stats, WARMUP } from "./engine.mjs";

// Thresholds from docs/plans/finance-lab.md (owner brief, 2026-12-04).
export const GATE = { windows: 10, need: 9, profitFactor: 1.6, maxDrawdown: 0.03 };

export function walkForward(curve, gate = GATE) {
  const size = Math.floor((curve.length - 1) / gate.windows);
  if (size < 20) throw new Error(`too little data: ${curve.length} days for ${gate.windows} windows`);
  const windows = Array.from({ length: gate.windows }, (_, i) => {
    const part = curve.slice(i * size, i === gate.windows - 1 ? curve.length : (i + 1) * size + 1), s = stats(part);
    return { from: part[0].date, to: part.at(-1).date, ...s, pass: s.total > 0 && s.sharpe > 0 && s.profitFactor >= gate.profitFactor && -s.maxDrawdown <= gate.maxDrawdown };
  });
  const passed = windows.filter((w) => w.pass).length;
  return { windows, passed, profitable: windows.filter((w) => w.total > 0).length, pass: passed >= gate.need };
}

export function scorecard(rows) {
  const out = Object.entries(STRATEGIES).map(([name, f]) => { const { curve, acc } = simulate(rows, f); return { name, ...stats(curve), breakerHits: acc.breakerHits, wf: walkForward(curve) }; });
  const hold = buyAndHold(rows, WARMUP);
  out.push({ name: "buy and hold", ...stats(hold), breakerHits: 0, wf: walkForward(hold) });
  return out;
}

const pct = (x) => `${(x * 100).toFixed(1)}%`;
export function table(cards) {
  return ["| Method | Per year | Worst fall | Sharpe | Profitable periods | Strict gate |", "|---|---|---|---|---|---|",
    ...cards.map((c) => `| ${c.name} | ${pct(c.yearly)} | ${pct(c.maxDrawdown)} | ${c.sharpe.toFixed(2)} | ${c.wf.profitable}/10 | ${c.wf.pass ? "PASS" : "FAIL"} (${c.wf.passed}/10) |`)].join("\n");
}

function selfTest() {
  // Synthetic series, not market data.
  let fail = 0;
  const ok = (l, c) => { console.log(`${c ? "ok  " : "FAIL"} ${l}`); if (!c) fail++; };
  const curve = (f, n = 1001) => { let e = 1000; return Array.from({ length: n }, (_, i) => ({ date: new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10), equity: i ? (e *= 1 + f(i)) : e })); };
  ok("steady gains pass", walkForward(curve((i) => (i % 3 ? 0.002 : -0.001))).pass);
  ok("steady losses fail", walkForward(curve((i) => (i % 3 ? -0.002 : 0.001))).passed === 0);
  ok("one lucky period fails", !walkForward(curve((i) => (i < 100 ? 0.01 : i % 2 ? 0.001 : -0.001))).pass);
  ok("two bad periods out of ten fail", !walkForward(curve((i) => (i > 800 ? -0.001 : i % 3 ? 0.002 : -0.001))).pass);
  ok("one bad period out of ten passes", walkForward(curve((i) => (i > 900 ? -0.001 : i % 3 ? 0.002 : -0.001))).pass);
  ok("deep falls fail even when profitable", !walkForward(curve((i) => (i % 20 === 0 ? -0.05 : 0.01))).pass);
  let threw = false; try { walkForward(curve(() => 0.001, 50)); } catch (e) { threw = /too little data/.test(e.message); }
  ok("short history is refused", threw);
  if (fail) process.exit(1);
  console.log("self-test passed (synthetic data)");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--self-test")) selfTest();
  else {
    const d = JSON.parse(fs.readFileSync(process.argv[2] || "data/finance/prices.json", "utf8")), errs = checkRows(d.rows);
    if (errs.length) { console.error(errs.slice(0, 10).join("\n")); process.exit(1); }
    console.log(`Source: ${d.source}; ${d.rows[WARMUP].date} to ${d.rows.at(-1).date}\n\n${table(scorecard(d.rows))}`);
  }
}
