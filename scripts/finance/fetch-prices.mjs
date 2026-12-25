#!/usr/bin/env node
// Daily closing prices (dividend-adjusted) from Yahoo Finance's public chart endpoint. No key, no account. Runs on GitHub Actions.
//   node scripts/finance/fetch-prices.mjs [out.json]
import fs from "node:fs";
import path from "node:path";
import { UNIVERSE, checkRows } from "./engine.mjs";

const out = process.argv[2] || "data/finance/prices.json", today = new Date().toISOString().slice(0, 10);
const from = Date.UTC(2017, 11, 1) / 1000, to = Math.floor(Date.now() / 1000);

async function series(sym) {
  let last;
  for (let n = 0; n < 4; n++) {
    if (n) await new Promise((r) => setTimeout(r, 2000 * 2 ** n));
    try {
      const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?period1=${from}&period2=${to}&interval=1d&events=div%2Csplits`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = (await res.json()).chart.result[0], adj = r.indicators.adjclose?.[0].adjclose || r.indicators.quote[0].close;
      return new Map(r.timestamp.map((t, i) => [new Date(t * 1000).toISOString().slice(0, 10), adj[i]]).filter(([d, p]) => p > 0 && d < today));
    } catch (e) { last = e; }
  }
  throw new Error(`${sym}: ${last.message}`);
}

const syms = Object.keys(UNIVERSE), data = {};
for (const s of syms) data[s] = await series(s);
const rows = [...data.SPY.keys()].sort().filter((d) => syms.every((s) => data[s].has(d))).map((date) => ({ date, px: Object.fromEntries(syms.map((s) => [s, Number(data[s].get(date).toPrecision(7))])) }));
const errs = checkRows(rows, today);
if (errs.length) { console.error(`Prices refused:\n${errs.slice(0, 10).join("\n")}`); process.exit(1); }
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `{"source":"Yahoo Finance chart API, adjusted close","fetched":"${today}","rows":[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`);
console.log(`${rows.length} days, ${rows[0].date} to ${rows.at(-1).date}, ${syms.length} assets`);
