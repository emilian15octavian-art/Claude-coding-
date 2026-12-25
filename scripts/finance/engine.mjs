// Paper-trading engine shared by the backtest and the daily desk. SIMULATION ONLY: no broker code, no keys, no orders.
export const SIMULATION_ONLY = true;

export const UNIVERSE = {
  SPY: { group: "shares", name: "US shares" },
  GLD: { group: "metal", name: "Gold" },
  IEF: { group: "bonds", name: "US 7-10y bonds" },
  DBC: { group: "commodities", name: "Commodity basket" },
  XLE: { group: "energy", name: "Oil and gas companies" },
  URA: { group: "energy", name: "Uranium" },
  ICLN: { group: "energy", name: "Clean energy" },
  PHO: { group: "water", name: "Water infrastructure" },
  "BTC-USD": { group: "crypto", name: "Bitcoin" },
  "ETH-USD": { group: "crypto", name: "Ether" },
};

export const RISK = { maxAsset: 0.2, maxCrypto: 0.1, maxEnergy: 0.3, maxGross: 1, breaker: 0.1, coolDays: 21, cost: 0.002 };

const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const std = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };

// hist = rows up to and including today: [{ date, px: { SPY: 1, ... } }]
const col = (hist, s, n) => hist.slice(-n).map((r) => r.px[s]);
const aboveAverage = (hist, s) => hist.at(-1).px[s] > mean(col(hist, s, 200));
export const WARMUP = 200;

export const STRATEGIES = {
  // Each asset gets an equal slot; it sits in cash while the price is under its 200-day average.
  trend(hist, syms) { return Object.fromEntries(syms.filter((s) => aboveAverage(hist, s)).map((s) => [s, 1 / syms.length])); },
  // The four strongest risers of the last 126 days, only if they are rising.
  momentum(hist, syms) {
    const r = syms.map((s) => [s, hist.at(-1).px[s] / hist.at(-127).px[s] - 1]).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
    return Object.fromEntries(r.map(([s]) => [s, 0.25]));
  },
  // Trend filter, with calmer assets given more weight, scaled to about 8% yearly volatility (assumes assets move together).
  calm(hist, syms) {
    const on = syms.filter((s) => aboveAverage(hist, s));
    return Object.fromEntries(on.map((s) => {
      const c = col(hist, s, 64), vol = std(c.slice(1).map((x, i) => x / c[i] - 1)) * Math.sqrt(252);
      return [s, 0.08 / Math.max(vol, 0.02) / syms.length];
    }));
  },
};

// The risk officer may only shrink positions, never add.
export function riskOfficer(target, rules = RISK) {
  const w = Object.fromEntries(Object.entries(target).filter(([, x]) => x > 0).map(([s, x]) => [s, Math.min(x, rules.maxAsset)]));
  const cap = (group, max) => {
    const ss = Object.keys(w).filter((s) => UNIVERSE[s]?.group === group), sum = ss.reduce((a, s) => a + w[s], 0);
    if (sum > max) for (const s of ss) w[s] *= max / sum;
  };
  cap("crypto", rules.maxCrypto);
  cap("energy", rules.maxEnergy);
  const gross = Object.values(w).reduce((a, x) => a + x, 0);
  if (gross > rules.maxGross) for (const s of Object.keys(w)) w[s] *= rules.maxGross / gross;
  return w;
}

export const newAccount = (cash = 1000) => ({ cash, held: {}, peak: cash, pending: null, cooling: 0, lastRebalance: null, equity: cash, costs: 0, breakerHits: 0 });

// Advance one trading day. A decision made at today's close is filled at the NEXT close, so no look-ahead.
export function step(acc, hist, strategy, rules = RISK) {
  const { date, px } = hist.at(-1), before = hist.at(-2)?.px;
  // Holdings are kept in dollars and grown by today's return. Adjusted prices are rewritten after every dividend or
  // split, so share counts from an earlier download would no longer match.
  for (const s of Object.keys(acc.held)) acc.held[s] *= px[s] / before[s];
  const value = () => acc.cash + Object.values(acc.held).reduce((s, x) => s + x, 0);
  const trades = [];
  if (acc.pending) {
    const eq = value();
    const names = new Set([...Object.keys(acc.held), ...Object.keys(acc.pending)]);
    const deltas = [...names].map((s) => [s, (acc.pending[s] || 0) * eq - (acc.held[s] || 0)]);
    const fee = deltas.reduce((a, [, d]) => a + Math.abs(d), 0) * rules.cost;
    for (const [s, d] of deltas) {
      if (Math.abs(d) < 1e-9) continue;
      acc.held[s] = (acc.held[s] || 0) + d;
      acc.cash -= d;
      if (!acc.pending[s]) delete acc.held[s];
      trades.push({ date, asset: s, amount: Math.round(d * 100) / 100 });
    }
    acc.cash -= fee;
    acc.costs += fee;
    acc.pending = null;
  }
  acc.equity = value();
  acc.peak = Math.max(acc.peak, acc.equity);
  if (acc.cooling > 0) {
    acc.cooling--;
    if (acc.cooling === 0) { acc.peak = acc.equity; acc.lastRebalance = null; }
  } else if (acc.equity / acc.peak - 1 <= -rules.breaker) {
    acc.pending = {};
    acc.cooling = rules.coolDays;
    acc.breakerHits++;
  }
  if (acc.cooling === 0 && !acc.pending && acc.lastRebalance !== date.slice(0, 7)) {
    acc.pending = riskOfficer(strategy(hist, Object.keys(px)), rules);
    acc.lastRebalance = date.slice(0, 7);
  }
  return trades;
}

// Buy equal amounts once and never touch them again: the bar every strategy has to clear.
export function buyAndHold(rows, start = 0, cash = 1000) {
  const syms = Object.keys(rows[0].px), first = rows[start].px;
  return rows.slice(start).map((r) => ({ date: r.date, equity: cash * mean(syms.map((s) => r.px[s] / first[s])) }));
}

export function simulate(rows, strategy, rules = RISK) {
  const acc = newAccount(), curve = [];
  for (let i = WARMUP; i < rows.length; i++) {
    step(acc, rows.slice(Math.max(0, i - WARMUP), i + 1), strategy, rules);
    curve.push({ date: rows[i].date, equity: acc.equity });
  }
  return { curve, acc };
}

export function stats(curve) {
  const r = curve.slice(1).map((c, i) => c.equity / curve[i].equity - 1);
  let peak = -Infinity, dd = 0;
  for (const c of curve) { peak = Math.max(peak, c.equity); dd = Math.min(dd, c.equity / peak - 1); }
  const up = r.filter((x) => x > 0).reduce((a, x) => a + x, 0), down = -r.filter((x) => x < 0).reduce((a, x) => a + x, 0), sd = std(r);
  return {
    days: r.length,
    total: curve.at(-1).equity / curve[0].equity - 1,
    yearly: r.length ? (curve.at(-1).equity / curve[0].equity) ** (252 / r.length) - 1 : 0,
    maxDrawdown: dd,
    sharpe: sd ? (mean(r) / sd) * Math.sqrt(252) : 0,
    profitFactor: down ? up / down : up ? Infinity : 0,
  };
}

// Refuse suspicious data instead of trading on it.
export function checkRows(rows, today) {
  const errs = [];
  if (rows.length <= WARMUP) errs.push(`only ${rows.length} days of prices, need more than ${WARMUP}`);
  rows.forEach((r, i) => {
    if (i && r.date <= rows[i - 1].date) errs.push(`dates out of order at ${r.date}`);
    for (const [s, p] of Object.entries(r.px)) {
      if (!(p > 0)) errs.push(`${s} has no valid price on ${r.date}`);
      else if (i) { const m = Math.abs(p / rows[i - 1].px[s] - 1), lim = UNIVERSE[s]?.group === "crypto" ? 0.6 : 0.4; if (m > lim) errs.push(`${s} moved ${(m * 100).toFixed(0)}% on ${r.date}`); }
    }
  });
  if (rows.length && today) { const age = (Date.parse(today) - Date.parse(rows.at(-1).date)) / 864e5; if (age > 6) errs.push(`prices are ${age} days old`); }
  return errs;
}
