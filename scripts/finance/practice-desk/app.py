"""Practice trading desk. Start it with:  python app.py

The page only opens on this computer (127.0.0.1). No internet, accounts or real money.
  python app.py --practice   30+ pretend trades on 20 made-up markets, compared with buy and hold
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from engine import LABEL, Desk

HERE = Path(__file__).resolve().parent
LEDGER = HERE / "my-practice" / "ledger.json"


def save(desk: Desk, file: Path) -> None:
    file.parent.mkdir(parents=True, exist_ok=True)
    tmp = file.with_suffix(".tmp")
    tmp.write_text(json.dumps({"label": LABEL, "seed": desk.seed, "day": desk.day, "stats": desk.stats(),
                               "refusal_reasons": desk.reasons, "ledger": desk.ledger}, indent=1), encoding="utf-8")
    os.replace(tmp, file)


def whole(value, low: int, high: int) -> int:
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"needs a whole number from {low} to {high}")
    return value


def act(desk: Desk, ask: dict) -> None:
    action = ask.get("action")
    if action == "run":
        for _ in range(whole(ask.get("days"), 1, 250)):
            if not desk.step():
                break
    elif action == "break":
        desk.break_next = True
        desk.step()
    elif action == "reset":
        desk.reset(whole(ask.get("seed"), 0, 999999))
    elif action in ("pause", "resume", "stop"):
        getattr(desk, action)()
    elif action == "quit":
        desk.stop("program closed")
    else:
        raise ValueError("unknown button")


def make_server(port: int = 8316, ledger: Path = LEDGER) -> ThreadingHTTPServer:
    desk, lock = Desk(), threading.Lock()

    class Page(BaseHTTPRequestHandler):
        def reply(self, code: int, body: bytes, kind: str = "application/json") -> None:
            self.send_response(code)
            for k, v in {"Content-Type": f"{kind}; charset=utf-8", "Content-Length": str(len(body)), "Cache-Control": "no-store",
                         "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff"}.items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def ours(self) -> bool:
            """Other websites open in your browser must not be able to press the buttons."""
            port = self.server.server_port
            hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
            origin = self.headers.get("Origin")
            return self.headers.get("Host") in hosts and (origin is None or origin in {f"http://{h}" for h in hosts})

        def do_GET(self):
            if not self.ours():
                return self.reply(403, b"{}")
            if self.path == "/":
                return self.reply(200, (HERE / "page.html").read_bytes(), "text/html")
            if self.path == "/state":
                with lock:
                    return self.reply(200, json.dumps(desk.view()).encode())
            return self.reply(404, b"{}")

        def do_POST(self):
            if not self.ours() or self.headers.get("Content-Type") != "application/json" or self.path != "/do":
                return self.reply(403, b"{}")
            try:
                size = int(self.headers.get("Content-Length", 0))
                ask = json.loads(self.rfile.read(size)) if 0 < size < 1000 else None
                if not isinstance(ask, dict):
                    raise ValueError("empty request")
                with lock:
                    act(desk, ask)
                    if ask["action"] == "quit":
                        save(desk, ledger)
                    body = json.dumps(desk.view()).encode()
            except (ValueError, KeyError) as e:
                return self.reply(400, json.dumps({"error": str(e)}).encode())
            self.reply(200, body)
            if ask["action"] == "quit":
                threading.Thread(target=self.server.shutdown, daemon=True).start()

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", port), Page)
    server.desk, server.ledger = desk, ledger
    return server


def practice(markets: int = 20, days: int = 500) -> None:
    print(f"{LABEL}\n{markets} made-up markets, {days} pretend days each.\n")
    print("market  trades  desk     hold     desk fall  hold fall  refused")
    rows = []
    for seed in range(1, markets + 1):
        d = Desk(seed=seed)
        for _ in range(days):
            d.step()
        s = d.stats()
        rows.append(s)
        print(f"{seed:>6}  {s['closed']:>6}  {s['net']:>+6.1%}  {s['hold_net']:>+7.1%}  {s['fall']:>9.1%}  {s['hold_fall']:>9.1%}  {s['refused_rate']:>7.0%}")
    avg = lambda k: sum(r[k] for r in rows) / len(rows)
    print(f"\nAverage: desk {avg('net'):+.1%}, buy and hold {avg('hold_net'):+.1%}. Worst fall: desk {avg('fall'):.1%}, buy and hold {avg('hold_fall'):.1%}.")
    print(f"The desk earned more than buy and hold in {sum(r['net'] > r['hold_net'] for r in rows)} of {markets} markets.")
    print("These prices are invented, so this says nothing about real markets.")


def main() -> None:
    p = argparse.ArgumentParser(description=LABEL)
    p.add_argument("--practice", action="store_true")
    p.add_argument("--port", type=int, default=8316)
    p.add_argument("--no-browser", action="store_true")
    a = p.parse_args()
    if a.practice:
        return practice()
    try:
        server = make_server(a.port)
    except OSError:
        sys.exit(f"Something already uses port {a.port}. Close the other window, or try: python app.py --port {a.port + 1}")
    url = f"http://127.0.0.1:{server.server_port}"
    print(f"{LABEL}\nOpen {url} in your browser. To close: press Close app on the page, or Ctrl+C here.", flush=True)
    if not a.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.desk.stop("program closed")
        save(server.desk, server.ledger)
    server.server_close()
    print(f"Closed safely. Your pretend trades are in {server.ledger}")


if __name__ == "__main__":
    main()
