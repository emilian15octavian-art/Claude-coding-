#!/usr/bin/env node
// Would an account have broken a typical "funded trader" rule set? Defaults are examples: read the firm's own contract.
//   node scripts/finance/prop-rules.mjs --self-test
import { pathToFileURL } from "node:url";

export const DEFAULTS = { dailyLoss: 0.05, trailingDrawdown: 0.1, consistency: 0.3 };

export function propCheck(curve, rules = DEFAULTS) {
  const start = curve[0].equity, breaches = [];
  let peak = start, best = 0;
  for (let i = 1; i < curve.length; i++) {
    const day = curve[i].equity - curve[i - 1].equity;
    peak = Math.max(peak, curve[i].equity);
    best = Math.max(best, day);
    if (day <= -rules.dailyLoss * start) breaches.push({ rule: "daily loss", date: curve[i].date });
    if (curve[i].equity <= peak - rules.trailingDrawdown * start) breaches.push({ rule: "trailing drawdown", date: curve[i].date });
  }
  const profit = curve.at(-1).equity - start;
  if (profit > 0 && best / profit > rules.consistency) breaches.push({ rule: "consistency", date: curve.at(-1).date });
  return { ok: breaches.length === 0, breaches, profit };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let fail = 0;
  const ok = (l, c) => { console.log(`${c ? "ok  " : "FAIL"} ${l}`); if (!c) fail++; };
  const mk = (...e) => e.map((equity, i) => ({ date: `2026-01-${String(i + 1).padStart(2, "0")}`, equity }));
  const has = (r, n) => r.breaches.some((b) => b.rule === n);
  ok("smooth account passes", propCheck(mk(1000, 1010, 1020, 1030, 1040)).ok);
  ok("5% day is caught", has(propCheck(mk(1000, 950)), "daily loss"));
  ok("slow slide from the peak is caught", has(propCheck(mk(1000, 1040, 1010, 980, 950, 939)), "trailing drawdown"));
  ok("slide just inside the limit passes", !has(propCheck(mk(1000, 1040, 1010, 980, 950, 941)), "trailing drawdown"));
  ok("one-day wonder is caught", has(propCheck(mk(1000, 1001, 1050, 1051)), "consistency"));
  if (fail) process.exit(1);
  console.log("self-test passed (synthetic data)");
}
