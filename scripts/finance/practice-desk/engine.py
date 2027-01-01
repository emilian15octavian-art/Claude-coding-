"""Practice trading desk: pretend money, made-up prices, no internet.

There is no broker, wallet, key or live-order code here, on purpose.
One step is one pretend day. The same seed always gives the same story.
"""
from __future__ import annotations

import math
import random
from dataclasses import asdict, dataclass, field

LABEL = "SIMULATED: pretend money, made-up prices and headlines"
START_CASH = 1000.0
WARMUP_DAYS = 25  # the scanner needs some history before the first trade

# Invented assets. Drift and wobble are per year and are guesses, not forecasts.
ASSETS = {
    "SIM-STOCKS": {"group": "shares", "price": 100.0, "drift": 0.06, "wobble": 0.18},
    "SIM-GOLD": {"group": "metal", "price": 50.0, "drift": 0.03, "wobble": 0.15},
    "SIM-ENERGY": {"group": "energy", "price": 80.0, "drift": 0.03, "wobble": 0.28},
    "SIM-WATER": {"group": "shares", "price": 40.0, "drift": 0.05, "wobble": 0.20},
    "SIM-BTC": {"group": "crypto", "price": 300.0, "drift": 0.10, "wobble": 0.60},
    "SIM-ETH": {"group": "crypto", "price": 30.0, "drift": 0.08, "wobble": 0.75},
}

GOOD_WORDS = {"growth", "record", "approval", "strong", "upgrade", "demand"}
BAD_WORDS = {"lawsuit", "fraud", "outage", "weak", "downgrade", "ban"}


@dataclass(frozen=True)
class Rules:
    risk_per_trade: float = 0.01   # lose at most about 1% of the account at the stop
    max_asset: float = 0.20
    max_crypto: float = 0.10
    max_invested: float = 0.80
    max_positions: int = 4
    daily_loss: float = 0.03
    max_drawdown: float = 0.10
    cool_days: int = 21
    bad_news: float = -0.5
    lock_after_bad_days: int = 3


@dataclass(frozen=True)
class Costs:
    fee: float = 0.001             # 0.1% of every order
    max_slippage: float = 0.002    # up to 0.2% worse price than expected
    delay_chance: float = 0.15
    fail_chance: float = 0.05


@dataclass
class Order:
    id: int
    day: int
    asset: str
    side: str
    units: float
    price: float
    stop: float | None
    why: str
    due: int = 0


@dataclass
class Position:
    units: float
    entry: float
    stop: float
    cost: float
    day: int


def is_number(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


class Market:
    """Made-up prices and headlines from a seed."""

    def __init__(self, seed: int, glitch_chance: float = 0.01):
        self.rng = random.Random(f"market-{seed}")
        self.glitch_chance = glitch_chance
        self.day = 0
        self.prices = {a: v["price"] for a, v in ASSETS.items()}
        self.mood = {a: 0.0 for a in ASSETS}

    def next(self) -> tuple[dict, dict]:
        self.day += 1
        quotes, news = {}, {}
        for a, v in ASSETS.items():
            if self.rng.random() < 0.03:
                self.mood[a] = self.rng.choice([-1, 0, 1]) * v["wobble"]
            # Without the last part of this line, jumpy assets would rise on average for no reason.
            pull = v["drift"] + self.mood[a] - v["wobble"] ** 2 / 2
            step = pull / 252 + v["wobble"] / math.sqrt(252) * self.rng.gauss(0, 1)
            self.prices[a] = max(0.01, self.prices[a] * math.exp(step))
            quotes[a] = {"price": self.prices[a], "day": self.day}
            tilt = 0.5 + 0.25 * (self.mood[a] > 0) - 0.25 * (self.mood[a] < 0)
            news[a] = []
            for _ in range(self.rng.choice([0, 1, 1, 2])):
                words = GOOD_WORDS if self.rng.random() < tilt else BAD_WORDS
                news[a].append(f"{a}: made-up headline about {self.rng.choice(sorted(words))}")
        if self.rng.random() < self.glitch_chance:
            a = self.rng.choice(list(ASSETS))
            quotes[a] = None if self.rng.random() < 0.5 else {**quotes[a], "day": self.day - 2}
        return quotes, news


def data_problems(quotes: dict, day: int) -> list[str]:
    """Any missing, old or impossible price stops the whole desk for the day."""
    out = []
    for a in ASSETS:
        q = quotes.get(a)
        if not q:
            out.append(f"{a}: price is missing")
        elif not is_number(q.get("price")) or q["price"] <= 0:
            out.append(f"{a}: price is not a real number")
        elif q.get("day") != day:
            out.append(f"{a}: price is old")
    return out


def scan(history: list[float]) -> dict:
    """Market scanner: is the price above its 20-day average and its price 10 days ago?"""
    if len(history) < 21:
        return {"signal": "wait", "why": "not enough history", "gap": 0.0}
    now, avg, before = history[-1], sum(history[-20:]) / 20, history[-11]
    gap = now / avg - 1
    if now > avg and now > before:
        return {"signal": "up", "why": f"{gap:+.1%} against its 20-day average, and rising", "gap": gap}
    if now < avg:
        return {"signal": "down", "why": f"{gap:+.1%} against its 20-day average", "gap": gap}
    return {"signal": "wait", "why": "no clear direction", "gap": gap}


def sentiment(headlines: list[str]) -> dict:
    """Counts good and bad words. It does not understand meaning."""
    good = bad = 0
    for h in headlines:
        words = set(h.lower().split())
        good += len(words & GOOD_WORDS)
        bad += len(words & BAD_WORDS)
    n = good + bad
    return {"score": (good - bad) / n if n else 0.0, "good": good, "bad": bad}


def risk_gate(order: Order, s: dict, rules: Rules, costs: Costs) -> list[str]:
    """The only door to a trade. Same input, same answer. An empty list means allowed.

    Every buy reason is listed, not only the first. Sells lower risk, so they
    only need good data and something to sell.
    """
    if s["status"] != "running":
        return [f"desk is {s['status']}"]
    why = []
    if s["data_problems"]:
        why.append("bad data")
    if not is_number(order.units) or order.units <= 0 or not is_number(order.price) or order.price <= 0:
        return why + ["order size or price is not valid"]
    if order.side == "sell":
        if order.units > s["units"].get(order.asset, 0) + 1e-9:
            why.append("selling more than we hold")
        return why
    if order.side != "buy":
        return why + ["unknown order type"]
    equity = s["equity"]
    cost = order.units * order.price * (1 + costs.max_slippage) * (1 + costs.fee)
    if not is_number(order.stop) or not 0 < order.stop < order.price:
        why.append("no valid stop price")
    elif order.units * (order.price - order.stop) > equity * rules.risk_per_trade * 1.001:
        why.append("risks too much on one trade")
    if cost > s["cash"]:
        why.append("not enough cash")
    if s["held"].get(order.asset, 0) + cost > equity * rules.max_asset:
        why.append("too much in one asset")
    if ASSETS[order.asset]["group"] == "crypto":
        crypto = sum(v for a, v in s["held"].items() if ASSETS[a]["group"] == "crypto")
        if crypto + cost > equity * rules.max_crypto:
            why.append("too much in crypto")
    if sum(s["held"].values()) + cost > equity * rules.max_invested:
        why.append("too much invested")
    if order.asset not in s["held"] and len(s["held"]) >= rules.max_positions:
        why.append("too many open positions")
    if s["day_change"] <= -rules.daily_loss:
        why.append("daily loss limit reached")
    if s["cooling"]:
        why.append("cooling down after a big fall")
    if s["sentiment"].get(order.asset, 0) <= rules.bad_news:
        why.append("bad news today")
    return why


def worst_fall(curve: list[float]) -> float:
    peak, worst = 0.0, 0.0
    for v in curve:
        peak = max(peak, v)
        if peak:
            worst = max(worst, 1 - v / peak)
    return worst


@dataclass
class Desk:
    seed: int = 316
    rules: Rules = field(default_factory=Rules)
    costs: Costs = field(default_factory=Costs)
    glitch_chance: float = 0.01

    def __post_init__(self):
        self.reset(self.seed)

    def reset(self, seed: int | None = None) -> None:
        self.seed = self.seed if seed is None else int(seed)
        self.market = Market(self.seed, self.glitch_chance)
        self.luck = random.Random(f"orders-{self.seed}")  # late, failed and worse-price orders
        self.status, self.day, self.cash = "running", 0, START_CASH
        self.positions: dict[str, Position] = {}
        self.pending: list[Order] = []
        self.ledger: list[dict] = []
        self.history = {a: [] for a in ASSETS}
        self.curve, self.hold_curve = [], []
        self.hold_units: dict[str, float] | None = None
        self.scans, self.news, self.moods, self.problems = {}, {}, {}, []
        self.bad_days = self.cool_until = self.next_id = 0
        self.break_next = False
        self.peak, self.day_change = START_CASH, 0.0
        self.counts = dict.fromkeys(["proposed", "refused", "filled", "late", "failed", "cancelled", "closed", "won"], 0)
        self.reasons: dict[str, int] = {}
        self.fees = self.slippage = 0.0
        for _ in range(WARMUP_DAYS):
            _, _ = self.market.next()
            self.day += 1
            for a in ASSETS:
                self.history[a].append(self.market.prices[a])
        self._mark()

    # Buttons
    def pause(self):
        if self.status == "running":
            self.status = "paused"

    def resume(self):
        if self.status == "paused":
            self.status = "running"

    def stop(self, why: str = "stopped by you"):
        """Cancels every waiting order. Only Reset starts the desk again."""
        for o in self.pending:
            self._log(o, "cancelled", [why])
            self.counts["cancelled"] += 1
        self.pending = []
        self.status = "stopped"

    # One pretend day
    def step(self) -> bool:
        if self.status != "running":
            return False
        quotes, self.news = self.market.next()
        self.day += 1
        if self.break_next:
            quotes[next(iter(ASSETS))] = None
            self.break_next = False
        self.problems = data_problems(quotes, self.day)
        if self.problems:
            self.bad_days += 1
            self.curve.append(self.curve[-1])
            self.hold_curve.append(self.hold_curve[-1])
            if self.bad_days >= self.rules.lock_after_bad_days:
                self.stop("bad data several days in a row")
            return True
        self.bad_days = 0
        for a in ASSETS:
            self.history[a].append(quotes[a]["price"])
        self.scans = {a: scan(self.history[a]) for a in ASSETS}
        self.moods = {a: sentiment(self.news.get(a, [])) for a in ASSETS}
        self._mark()
        due = [o for o in self.pending if o.due <= self.day]
        self.pending = [o for o in self.pending if o.due > self.day]
        for o in due:
            self._fill(o)
        self._exits()
        self._entries()
        self._mark(replace=True)
        return True

    def price(self, a: str) -> float:
        return self.history[a][-1]

    def equity(self) -> float:
        return self.cash + sum(p.units * self.price(a) for a, p in self.positions.items())

    def _mark(self, replace: bool = False) -> None:
        eq = self.equity()
        if self.hold_units is None:  # the baseline pays the same costs to get in
            each = START_CASH / len(ASSETS) / (1 + self.costs.fee) / (1 + self.costs.max_slippage / 2)
            self.hold_units = {a: each / self.price(a) for a in ASSETS}
        hold = sum(u * self.price(a) for a, u in self.hold_units.items())
        if replace:
            self.curve[-1], self.hold_curve[-1] = eq, hold
        else:
            self.curve.append(eq)
            self.hold_curve.append(hold)
        self.day_change = eq / self.curve[-2] - 1 if len(self.curve) > 1 else 0.0
        if self.cool_until and self.day >= self.cool_until:
            self.cool_until, self.peak = 0, eq
        self.peak = max(self.peak, eq)
        if not self.cool_until and eq <= self.peak * (1 - self.rules.max_drawdown):
            self.cool_until = self.day + self.rules.cool_days

    def snapshot(self) -> dict:
        held = {a: p.units * self.price(a) for a, p in self.positions.items()}
        reserved = 0.0
        for o in self.pending:  # waiting buys already count against every limit
            if o.side == "buy":
                value = o.units * self.price(o.asset)
                held[o.asset] = held.get(o.asset, 0) + value
                reserved += value * (1 + self.costs.max_slippage) * (1 + self.costs.fee)
        return {
            "status": self.status, "data_problems": self.problems, "equity": self.equity(),
            "cash": self.cash - reserved, "held": held, "units": {a: p.units for a, p in self.positions.items()},
            "day_change": self.day_change, "cooling": bool(self.cool_until),
            "sentiment": {a: m["score"] for a, m in self.moods.items()},
        }

    def submit(self, asset: str, side: str, units: float, stop: float | None, why: str) -> list[str]:
        self.next_id += 1
        o = Order(self.next_id, self.day, asset, side, units, self.price(asset), stop, why)
        self.counts["proposed"] += 1
        refused = risk_gate(o, self.snapshot(), self.rules, self.costs)
        if refused:
            self._refuse(o, refused)
        elif self.luck.random() < self.costs.delay_chance:
            o.due = self.day + self.luck.choice([1, 2])
            self.pending.append(o)
            self.counts["late"] += 1
            self._log(o, "late", ["order is waiting"])
        else:
            self._execute(o)
        return refused

    def _fill(self, o: Order) -> None:
        """A late order meets today's price, so the risk gate looks at it again."""
        o.price = self.price(o.asset)
        refused = risk_gate(o, self.snapshot(), self.rules, self.costs)
        if refused:
            self._refuse(o, refused)
        else:
            self._execute(o)

    def _refuse(self, o: Order, reasons: list[str]) -> None:
        self.counts["refused"] += 1
        for r in reasons:
            self.reasons[r] = self.reasons.get(r, 0) + 1
        self._log(o, "refused", reasons)

    def _execute(self, o: Order) -> None:
        if self.luck.random() < self.costs.fail_chance:
            self.counts["failed"] += 1
            self._log(o, "failed", ["pretend exchange did not fill it"])
            return
        slip = self.luck.random() * self.costs.max_slippage
        price = o.price * (1 + slip if o.side == "buy" else 1 - slip)
        fee = o.units * price * self.costs.fee
        self.fees += fee
        self.slippage += abs(price - o.price) * o.units
        self.counts["filled"] += 1
        profit = None
        if o.side == "buy":
            self.cash -= o.units * price + fee
            self.positions[o.asset] = Position(o.units, price, o.stop, o.units * price + fee, self.day)
        else:
            p = self.positions.pop(o.asset)
            self.cash += o.units * price - fee
            profit = o.units * price - fee - p.cost
            self.counts["closed"] += 1
            self.counts["won"] += profit > 0
        self._log(o, "filled", [o.why], price, fee, profit)

    def _log(self, o: Order, result: str, why: list[str], price=None, fee=0.0, profit=None) -> None:
        self.ledger.append({"simulated": True, "day": self.day, "order": o.id, "asset": o.asset, "side": o.side,
                            "units": round(o.units, 6), "price": round(price or o.price, 4), "fee": round(fee, 4),
                            "result": result, "why": "; ".join(why),
                            "profit": None if profit is None else round(profit, 2)})

    def _waiting(self, a: str) -> bool:
        return any(o.asset == a for o in self.pending)

    def _exits(self) -> None:
        for a, p in list(self.positions.items()):
            if self._waiting(a):
                continue
            if self.price(a) <= p.stop:
                self.submit(a, "sell", p.units, None, "stop price reached")
            elif self.scans[a]["signal"] == "down":
                self.submit(a, "sell", p.units, None, "scanner turned down")

    def _entries(self) -> None:
        ups = [a for a in ASSETS if self.scans[a]["signal"] == "up" and a not in self.positions and not self._waiting(a)]
        for a in sorted(ups, key=lambda x: -self.scans[x]["gap"]):
            price, eq = self.price(a), self.equity()
            moves = [abs(math.log(y / x)) for x, y in zip(self.history[a][-21:], self.history[a][-20:])]
            distance = min(0.25, max(0.02, 3 * sum(moves) / len(moves)))
            cap = self.rules.max_crypto if ASSETS[a]["group"] == "crypto" else self.rules.max_asset
            value = eq * min(self.rules.risk_per_trade / distance, cap * 0.95)
            self.submit(a, "buy", value / price, price * (1 - distance), "scanner: " + self.scans[a]["why"])

    def stats(self) -> dict:
        c = self.counts
        return {
            "net": self.curve[-1] / START_CASH - 1, "hold_net": self.hold_curve[-1] / START_CASH - 1,
            "fall": worst_fall(self.curve), "hold_fall": worst_fall(self.hold_curve),
            "refused_rate": c["refused"] / c["proposed"] if c["proposed"] else 0.0,
            "won_rate": c["won"] / c["closed"] if c["closed"] else 0.0,
            "fees": self.fees, "slippage": self.slippage, **c,
        }

    def view(self) -> dict:
        return {
            "label": LABEL, "seed": self.seed, "day": self.day, "status": self.status, "cash": self.cash,
            "equity": self.equity(), "cooling": bool(self.cool_until), "problems": self.problems,
            "curve": self.curve, "hold": self.hold_curve, "stats": self.stats(), "reasons": self.reasons,
            "rules": asdict(self.rules), "costs": asdict(self.costs), "waiting": len(self.pending),
            "assets": [{"name": a, "price": self.price(a), "scan": self.scans.get(a, {"signal": "wait", "why": "press Next day"}),
                        "mood": self.moods.get(a, {"score": 0.0, "good": 0, "bad": 0}), "news": self.news.get(a, []),
                        "held": self.positions[a].units * self.price(a) if a in self.positions else 0.0,
                        "stop": self.positions[a].stop if a in self.positions else None} for a in ASSETS],
            "ledger": self.ledger[-60:][::-1],
        }
