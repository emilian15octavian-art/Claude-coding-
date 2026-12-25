#!/usr/bin/env node
// Daily paper-trading desk: play money only. Each strategy runs its own 1,000-dollar pretend account next to buy-and-hold.
//   node scripts/finance/paper-desk.mjs [prices.json] [ledger.json] [report.md]   |   --self-test
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { RISK, SIMULATION_ONLY, STRATEGIES, UNIVERSE, WARMUP, buyAndHold, checkRows, newAccount, riskOfficer, simulate, stats, step } from "./engine.mjs";
import { scorecard, table } from "./walkforward.mjs";
import { propCheck } from "./prop-rules.mjs";

export const LIVE_BAR = { days: 126, maxDrawdown: 0.1 };

const VERSION = 2; // 2: holdings in dollars instead of share counts

export function advance(ledger, rows) {
  if (ledger && ledger.version !== VERSION) throw new Error(`paper ledger has format ${ledger.version ?? 1}, expected ${VERSION}: archive it and start a new one`);
  if (!ledger) {
    const date = rows.at(-1).date;
    ledger = { version: VERSION, simulationOnly: true, started: date, last: null, holdValue: null, hold: [], accounts: Object.fromEntries(Object.keys(STRATEGIES).map((n) => [n, { state: newAccount(), equity: [], trades: [] }])) };
  }
  let added = 0;
  rows.forEach((r, i) => {
    if (i < WARMUP || r.date < ledger.started || (ledger.last && r.date <= ledger.last)) return;
    for (const [n, a] of Object.entries(ledger.accounts)) {
      a.trades.push(...step(a.state, rows.slice(i - WARMUP, i + 1), STRATEGIES[n]));
      a.equity.push([r.date, Math.round(a.state.equity * 100) / 100]);
    }
    const s = Object.keys(r.px);
    ledger.holdValue = Object.fromEntries(s.map((k) => [k, ledger.holdValue ? (ledger.holdValue[k] * r.px[k]) / rows[i - 1].px[k] : 1000 / s.length]));
    ledger.hold.push([r.date, Math.round(Object.values(ledger.holdValue).reduce((t, x) => t + x, 0) * 100) / 100]);
    ledger.last = r.date;
    added++;
  });
  return { ledger, added };
}

const curve = (pairs) => pairs.map(([date, equity]) => ({ date, equity }));
export function verdict(a, hold, gatePass) {
  const c = curve(a.equity), s = stats(c), h = stats(curve(hold)), why = [];
  if (!gatePass) why.push("fails the strict test on past prices");
  if (s.days < LIVE_BAR.days) why.push(`${s.days} of ${LIVE_BAR.days} days recorded`);
  if (s.total <= 0) why.push("no profit yet");
  if (-s.maxDrawdown > LIVE_BAR.maxDrawdown) why.push("fell too far");
  if (s.sharpe <= h.sharpe) why.push("not better than doing nothing");
  if (!propCheck(c).ok) why.push("broke a safety rule");
  return why;
}

export function report(ledger, rows, source) {
  const pct = (x) => `${(x * 100).toFixed(2)}%`, line = [], cards = scorecard(rows);
  for (const [n, a] of Object.entries(ledger.accounts)) {
    const s = stats(curve(a.equity)), held = Object.entries(a.state.pending ?? {}).map(([k, w]) => `${UNIVERSE[k].name} ${(w * 100).toFixed(0)}%`);
    const now = Object.entries(a.state.held).map(([k, x]) => `${UNIVERSE[k].name} ${((x * 100) / a.state.equity).toFixed(0)}%`);
    line.push(`| ${n} | $${a.state.equity.toFixed(2)} | ${pct(s.total)} | ${pct(s.maxDrawdown)} | ${now.join(", ") || "cash"}${a.state.pending ? `; next: ${held.join(", ") || "cash"}` : ""} | ${verdict(a, ledger.hold, cards.find((c) => c.name === n).wf.pass).join("; ") || "bar cleared: talk it through first"} |`);
  }
  const h = stats(curve(ledger.hold));
  return `# Paper-trading desk\n\n**Play money. No broker, no real orders. Not financial advice.** Written by \`scripts/finance/paper-desk.mjs\`.\n\nPrices up to ${rows.at(-1).date} (${source}). Paper accounts started ${ledger.started} with $1,000 each.\n\n## Paper accounts\n\n| Method | Value | Result | Worst fall | Holding | Ready for real money? |\n|---|---|---|---|---|---|\n${line.join("\n")}\n| buy and hold (the bar to beat) | $${ledger.hold.at(-1)[1].toFixed(2)} | ${pct(h.total)} | ${pct(h.maxDrawdown)} | equal parts of everything | comparison only |\n\n## Test on past prices (${rows[WARMUP].date} to ${rows.at(-1).date})\n\n${table(cards)}\n\nThe strict gate is the one from the 4 December plan: at least 9 of 10 periods must each be profitable, with a profit factor of 1.6 or more and no fall over 3%. Trading costs of ${RISK.cost * 100}% are included; tax is not. Past results don't predict future ones, and these ten assets were picked knowing they still exist.\n\n## Risk rules\n\nNo borrowing, no short selling. At most ${RISK.maxAsset * 100}% in one asset, ${RISK.maxCrypto * 100}% in crypto, ${RISK.maxEnergy * 100}% in energy. A ${RISK.breaker * 100}% fall from the top moves the account to cash for ${RISK.coolDays} trading days.\n`;
}

function selfTest() {
  let fail = 0;
  const ok = (l, c) => { console.log(`${c ? "ok  " : "FAIL"} ${l}`); if (!c) fail++; };
  const syms = Object.keys(UNIVERSE), day = (i) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
  const mk = (n, f) => Array.from({ length: n }, (_, i) => ({ date: day(i), px: Object.fromEntries(syms.map((s, k) => [s, f(i, k)])) }));
  const rise = mk(420, (i, k) => 100 * 1.001 ** (i + k)), crash = mk(420, (i, k) => (i < 300 ? 100 * 1.001 ** (i + k) : 100 * 1.001 ** (300 + k) * 0.97 ** (i - 300)));
  ok("simulation lock is on", SIMULATION_ONLY === true);
  const w = riskOfficer({ "BTC-USD": 0.5, "ETH-USD": 0.5, URA: 0.5, ICLN: 0.5, SPY: 0.9 });
  ok("crypto, energy and asset caps hold", w["BTC-USD"] + w["ETH-USD"] <= 0.1 + 1e-9 && w.URA + w.ICLN <= 0.3 + 1e-9 && w.SPY <= 0.2);
  ok("never borrows", Object.values(riskOfficer(Object.fromEntries(syms.map((s) => [s, 1])))).reduce((a, x) => a + x, 0) <= 1 + 1e-9);
  ok("caps do not raise small positions", riskOfficer({ SPY: 0.05 }).SPY === 0.05);
  ok("rising market makes money", simulate(rise, STRATEGIES.trend).acc.equity > 1000);
  const c = simulate(crash, STRATEGIES.trend);
  ok("crash trips the breaker and limits the loss", c.acc.breakerHits >= 1 && stats(c.curve).maxDrawdown > -0.2 && stats(buyAndHold(crash, WARMUP)).maxDrawdown < -0.9);
  const spike = mk(260, () => 100); spike[230].px.SPY = 130; // an order decided on the spike day must not profit from the spike
  ok("no look-ahead: flat market never gains", simulate(spike, STRATEGIES.momentum).curve.every((x) => x.equity <= 1000 + 1e-6));
  const one = advance(null, rise.slice(0, 380)).ledger; const two = advance(structuredClone(one), rise);
  ok("ledger advances only new days", one.accounts.trend.equity.length === 1 && two.added === 40);
  ok("same day twice changes nothing", advance(structuredClone(two.ledger), rise).added === 0);
  const jumps = structuredClone(one); for (let n = 381; n <= rise.length; n++) advance(jumps, rise.slice(0, n));
  ok("daily runs equal one catch-up run", JSON.stringify(jumps) === JSON.stringify(two.ledger));
  // A 2-for-1 split and a dividend rewrite every earlier price; the paper accounts must not notice.
  const rewritten = rise.map((r) => ({ date: r.date, px: { ...r.px, SPY: r.px.SPY * 0.5, XLE: r.px.XLE * 0.97 } }));
  const mid = advance(advance(null, rise.slice(0, 380)).ledger, rise.slice(0, 400)).ledger;
  const a1 = advance(structuredClone(mid), rise).ledger, a2 = advance(structuredClone(mid), rewritten).ledger;
  ok("splits and dividends do not distort results", Object.keys(STRATEGIES).every((n) => Math.abs(a1.accounts[n].state.equity - a2.accounts[n].state.equity) < 0.01) && Math.abs(a1.hold.at(-1)[1] - a2.hold.at(-1)[1]) < 0.02);
  let old = ""; try { advance({ ...structuredClone(one), version: 1 }, rise); } catch (e) { old = e.message; }
  ok("old ledger format is refused", /format 1/.test(old));
  ok("stale prices refused", checkRows(rise, "2030-01-01").some((e) => e.includes("days old")));
  const bad = structuredClone(rise); bad[300].px.SPY *= 3; ok("price glitch refused", checkRows(bad).length > 0);
  ok("new account is not ready for real money", verdict(one.accounts.trend, one.hold, true).length > 0);
  if (fail) process.exit(1);
  console.log("self-test passed (synthetic data)");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--self-test")) selfTest();
  else {
    const [prices = "data/finance/prices.json", book = "data/finance/paper-ledger.json", md = "docs/agency/TRADING_REPORT.md"] = process.argv.slice(2);
    const d = JSON.parse(fs.readFileSync(prices, "utf8")), errs = checkRows(d.rows, new Date().toISOString().slice(0, 10));
    if (errs.length) { console.error(`Desk frozen, nothing changed:\n${errs.slice(0, 10).join("\n")}`); process.exit(1); }
    const { ledger, added } = advance(fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, "utf8")) : null, d.rows);
    for (const p of [book, md]) fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(book, JSON.stringify(ledger, null, 1) + "\n");
    fs.writeFileSync(md, report(ledger, d.rows, d.source));
    console.log(`${added} new day(s), last ${ledger.last}`);
  }
}
