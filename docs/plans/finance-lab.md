# Plan: macro futures, bonds and water-infrastructure research lab (owner brief, 2026-12-04)

**Scope and limits.** Research and paper simulation only: `SIMULATION_ONLY = true`, no broker connections, no keys, no orders, no promises of returns. Results are labelled with their data source; synthetic test series are labelled "synthetic, not market data". Not financial advice.

**Data.** FRED (Treasury 2Y/10Y/30Y, TIPS; free key), USGS NWIS water services and the US Drought Monitor (public), ETF prices for PHO/FIW/CGW/XYL/AWK/WTRG. This cloud environment blocks most of these hosts, so fetchers run on GitHub Actions or the owner's PC; caches are committed as dated CSV with source URLs.

## Build order (each = one TASKS.md item)
1. `scripts/finance/walkforward.mjs`: split a return series into 10 walk-forward windows; a strategy passes only if ≥ 9/10 windows have positive expectancy, profit factor ≥ 1.6, max trailing drawdown ≤ 3% and positive Sharpe. Pure functions + self-tests on labelled synthetic series (known pass/fail cases).
2. `scripts/finance/prop-rules.mjs`: daily loss limit, trailing high-water-mark drawdown, consistency rule (no day > 15–30% of total profit), configurable per firm; self-tests.
3. `scripts/finance/macro-water-lab.mjs`: steepener/flattener and drought-spread paper strategies on cached real data; NQH2O flagged low-liquidity and mapped to liquid water-infrastructure ETFs; `--walkforward-demo` prints the 9/10 scorecard with the data source.
4. `scripts/medic/medic-watchdog.mjs`: single-lease heartbeat lock, health probes, exponential backoff, primary → secondary → cached replay failover, simulated position freeze when data is > 15 s stale; `--simulate-drop` drill with logged recovery.
5. `scripts/finance/funding-scout.mjs`: tracker of prop-firm free trials/competitions and EU/Romanian water and climate grants; every entry needs an official URL and a checked date; scam patterns (upfront fees, guaranteed payouts) rejected.
6. `.agent-core/buffett-memory/`: margin of safety, circle of competence, moats, "never lose money", Berkshire's utility/energy holdings, each with a citation to the shareholder letters (berkshirehathaway.com); a PASS/CAUTION/VETO checklist for leverage, illiquidity and downside.
7. Admin panel ("SIMULATION MODE LOCKED", scorecard, medic health, funding board, Buffett critique): spec to the site session.

## Status (2026-12-24)
Steps 1 and 2 are built, plus a daily paper desk (`scripts/finance/`, workflow `paper-desk.yml`). On real prices since 2018 no method passes the strict gate. Steps 3 to 7 are open; step 5 is partly covered by `data/agency/opportunities.json`.
