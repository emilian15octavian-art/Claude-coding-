"""Run with: python -m unittest -v"""
import json
import tempfile
import threading
import unittest
import unittest.mock
import urllib.error
import urllib.request
from pathlib import Path

import app
from engine import ASSETS, Costs, Desk, Market, Order, Rules, data_problems, risk_gate, scan, sentiment, worst_fall

NO_LUCK = Costs(delay_chance=0, fail_chance=0)


def state(**kw):
    return {"status": "running", "data_problems": [], "equity": 1000, "cash": 1000, "held": {}, "units": {},
            "day_change": 0, "cooling": False, "sentiment": {}, **kw}


def buy(**kw):
    return Order(**{"id": 1, "day": 1, "asset": "SIM-GOLD", "side": "buy", "units": 1, "price": 100, "stop": 95, "why": "", **kw})


def check(order, **kw):
    return risk_gate(order, state(**kw), Rules(), Costs())


class RiskGate(unittest.TestCase):
    def test_a_normal_buy_is_allowed(self):
        self.assertEqual(check(buy()), [])

    def test_every_refusal_reason(self):
        cases = [
            ("desk is paused", buy(), {"status": "paused"}),
            ("desk is stopped", buy(), {"status": "stopped"}),
            ("bad data", buy(), {"data_problems": ["x"]}),
            ("no valid stop price", buy(stop=None), {}),
            ("no valid stop price", buy(stop=101), {}),
            ("risks too much on one trade", buy(stop=80), {}),
            ("not enough cash", buy(), {"cash": 50}),
            ("too much in one asset", buy(units=2), {}),
            ("too much in crypto", buy(asset="SIM-BTC"), {"held": {"SIM-ETH": 60}}),
            ("too much invested", buy(), {"held": {"SIM-STOCKS": 750}}),
            ("too many open positions", buy(asset="SIM-GOLD", units=.1), {"held": {a: 1 for a in ASSETS if a not in ("SIM-GOLD", "SIM-ETH")} }),
            ("daily loss limit reached", buy(), {"day_change": -0.03}),
            ("cooling down after a big fall", buy(), {"cooling": True}),
            ("bad news today", buy(), {"sentiment": {"SIM-GOLD": -1}}),
            ("selling more than we hold", buy(side="sell"), {}),
            ("unknown order type", buy(side="short"), {}),
        ]
        for reason, order, change in cases:
            with self.subTest(reason):
                self.assertIn(reason, check(order, **change))

    def test_bad_numbers_never_pass(self):
        for bad in (float("nan"), float("inf"), -1, 0, None, "5", True):
            with self.subTest(bad):
                self.assertTrue(check(buy(units=bad)))
                self.assertTrue(check(buy(price=bad)))

    def test_selling_is_allowed_during_a_bad_day(self):
        self.assertEqual(check(buy(side="sell"), units={"SIM-GOLD": 1}, day_change=-.2, cooling=True), [])


class Data(unittest.TestCase):
    def quotes(self):
        return {a: {"price": 1.0, "day": 9} for a in ASSETS}

    def test_missing_old_and_impossible_prices_are_caught(self):
        self.assertEqual(data_problems(self.quotes(), 9), [])
        for bad in (None, {"price": None, "day": 9}, {"price": float("nan"), "day": 9}, {"price": -1, "day": 9}, {"price": 1.0, "day": 8}):
            with self.subTest(bad):
                self.assertEqual(len(data_problems({**self.quotes(), "SIM-BTC": bad}, 9)), 1)

    def test_a_bad_day_makes_no_trades_and_moves_no_money(self):
        d = Desk(glitch_chance=0)
        for _ in range(40):
            d.step()
        before = (d.cash, len(d.ledger), d.equity())
        d.break_next = True
        d.step()
        self.assertTrue(d.problems)
        self.assertEqual(before, (d.cash, len(d.ledger), d.equity()))

    def test_bad_days_in_a_row_lock_the_desk(self):
        d = Desk(glitch_chance=0)
        for _ in range(3):
            d.break_next = True
            d.step()
        self.assertEqual(d.status, "stopped")
        self.assertFalse(d.step())


class Money(unittest.TestCase):
    def test_a_round_trip_at_the_same_price_loses_exactly_the_fees(self):
        d = Desk(costs=Costs(max_slippage=0, delay_chance=0, fail_chance=0))
        p = d.price("SIM-GOLD")
        self.assertEqual(d.submit("SIM-GOLD", "buy", 100 / p, p * .95, "t"), [])
        self.assertEqual(d.submit("SIM-GOLD", "sell", 100 / p, None, "t"), [])
        self.assertAlmostEqual(d.cash, 1000 - .2)
        self.assertAlmostEqual(d.fees, .2)

    def test_slippage_always_hurts(self):
        d = Desk(costs=Costs(fee=0, delay_chance=0, fail_chance=0))
        p = d.price("SIM-GOLD")
        d.submit("SIM-GOLD", "buy", 100 / p, p * .95, "t")
        self.assertGreater(d.positions["SIM-GOLD"].entry, p)
        d.submit("SIM-GOLD", "sell", 100 / p, None, "t")
        self.assertLess(d.cash, 1000)

    def test_failed_order_changes_nothing(self):
        d = Desk(costs=Costs(delay_chance=0, fail_chance=1))
        p = d.price("SIM-GOLD")
        d.submit("SIM-GOLD", "buy", 100 / p, p * .95, "t")
        self.assertEqual((d.cash, d.positions, d.counts["failed"]), (1000, {}, 1))

    def test_late_order_holds_its_money_and_is_checked_again(self):
        d = Desk(costs=Costs(delay_chance=1, fail_chance=0))
        p = d.price("SIM-GOLD")
        d.submit("SIM-GOLD", "buy", 100 / p, p * .95, "t")
        self.assertEqual(d.cash, 1000)
        self.assertLess(d.snapshot()["cash"], 901)
        o = d.pending.pop()
        d.moods = {"SIM-GOLD": {"score": -1}}
        d._fill(o)
        self.assertEqual(d.ledger[-1]["why"], "bad news today")
        self.assertEqual(d.positions, {})

    def test_limits_hold_over_many_made_up_years(self):
        for seed in range(12):
            d = Desk(seed=seed)
            for _ in range(500):
                before = set(d.positions)
                d.step()
                eq = d.equity()
                self.assertGreaterEqual(d.cash, -1e-9)
                self.assertLessEqual(len(d.positions), d.rules.max_positions)
                for a in set(d.positions) - before:
                    self.assertLessEqual(d.positions[a].units * d.price(a), eq * d.rules.max_asset * 1.001)
                flows = sum(r["profit"] for r in d.ledger if r["profit"] is not None)
                self.assertAlmostEqual(d.cash + sum(p.cost for p in d.positions.values()), 1000 + flows, delta=.005 * len(d.ledger) + .01)

    def test_big_fall_starts_a_cooldown(self):
        d = Desk(costs=NO_LUCK)
        d.cash = 890
        d._mark()
        self.assertTrue(d.snapshot()["cooling"])


class Buttons(unittest.TestCase):
    def test_pause_freezes_and_resume_continues(self):
        d = Desk()
        d.pause()
        self.assertFalse(d.step())
        d.resume()
        self.assertTrue(d.step())

    def test_stop_cancels_waiting_orders_and_only_reset_restarts(self):
        d = Desk(costs=Costs(delay_chance=1))
        p = d.price("SIM-GOLD")
        d.submit("SIM-GOLD", "buy", 100 / p, p * .95, "t")
        d.stop()
        d.resume()
        self.assertEqual((d.status, d.pending, d.counts["cancelled"]), ("stopped", [], 1))
        d.reset()
        self.assertEqual((d.status, d.cash, d.ledger), ("running", 1000, []))

    def test_same_seed_same_story(self):
        a, b = Desk(seed=5), Desk(seed=5)
        for _ in range(200):
            a.step(), b.step()
        self.assertEqual(a.view(), b.view())


class Readers(unittest.TestCase):
    def test_scanner_and_news(self):
        self.assertEqual(scan([1] * 5)["signal"], "wait")
        self.assertEqual(scan(list(range(1, 40)))["signal"], "up")
        self.assertEqual(scan(list(range(40, 1, -1)))["signal"], "down")
        self.assertEqual(sentiment(["record growth"])["score"], 1)
        self.assertEqual(sentiment(["fraud"])["score"], -1)
        self.assertEqual(sentiment([])["score"], 0)

    def test_made_up_prices_have_no_hidden_upward_push(self):
        flat = {"X": {"group": "crypto", "price": 1.0, "drift": 0.0, "wobble": 0.75}}
        with unittest.mock.patch.dict("engine.ASSETS", flat, clear=True):
            ends = []
            for seed in range(1500):
                m = Market(seed, 0)
                for _ in range(60):
                    m.next()
                    m.mood["X"] = 0.0
                ends.append(m.prices["X"])
        self.assertAlmostEqual(sum(ends) / len(ends), 1.0, delta=0.05)

    def test_worst_fall(self):
        self.assertAlmostEqual(worst_fall([100, 120, 90, 130]), .25)


class App(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.file = Path(self.dir.name) / "ledger.json"
        self.server = app.make_server(0, self.file)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.open = urllib.request.build_opener(urllib.request.ProxyHandler({})).open

    def tearDown(self):
        self.server.shutdown()
        self.thread.join(5)
        self.server.server_close()
        self.dir.cleanup()

    def post(self, action, headers=None, **body):
        r = urllib.request.Request(f"{self.url}/do", json.dumps({"action": action, **body}).encode(),
                                   {"Content-Type": "application/json", **(headers or {})})
        return json.load(self.open(r, timeout=5))

    def test_buttons_work_over_the_page(self):
        self.assertEqual(self.post("run", days=10)["day"], 35)
        self.assertEqual(self.post("pause")["status"], "paused")
        self.assertEqual(self.post("resume")["status"], "running")
        self.assertEqual(self.post("stop")["status"], "stopped")
        self.assertEqual(self.post("reset", seed=7)["seed"], 7)

    def test_page_is_labelled_and_only_this_computer_can_reach_it(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")
        self.assertIn(b"SIMULATED", self.open(self.url, timeout=5).read())

    def test_strangers_and_nonsense_are_refused(self):
        for headers in ({"Host": "evil.example"}, {"Origin": "https://evil.example"}, {"Content-Type": "text/plain"}):
            with self.subTest(headers), self.assertRaises(urllib.error.HTTPError):
                self.post("run", headers, days=1)
        for body in ({"action": "trade"}, {"action": "run", "days": 1e9}, {"action": "run", "days": "x"}, {"action": "reset", "seed": None}):
            with self.subTest(body), self.assertRaises(urllib.error.HTTPError):
                self.post(**body)

    def test_closing_saves_the_ledger_and_ends_the_program(self):
        self.post("run", days=60)
        self.assertEqual(self.post("quit")["status"], "stopped")
        self.thread.join(5)
        self.assertFalse(self.thread.is_alive())
        saved = json.loads(self.file.read_text())
        self.assertIn("SIMULATED", saved["label"])
        self.assertTrue(all(r["simulated"] for r in saved["ledger"]))


if __name__ == "__main__":
    unittest.main()
