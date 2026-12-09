#!/usr/bin/env python3
"""Fill a dispute/complaint web form and STOP before submit (human-in-the-loop).

Two modes:
  fill  (default, deterministic): Playwright fills fields from a field map you write per portal:
        cases/<id>/forms/<portal>.json = {"url": "...", "fields": [{"selector": "#name", "value": "..."},
        {"selector": "input[type=file]", "file": "cases/<id>/bundle/00_timeline.pdf"},
        {"selector": "#country", "select": "RO"}]}
        Values may use {dossier.path} placeholders, e.g. "{merchant.legal_entity_name}".
  agent (browser-use): an LLM navigates a multi-step portal from a plain-language task. Needs ANTHROPIC_API_KEY.

Both modes: no submit/send/pay click, no CAPTCHA solving, no login typing. At the end they save a
full-page PNG + PDF of the page, log both in the evidence ledger, write outbox/<portal>.payload.md and
open a pending approval. The browser stays open (headed mode) so the user can review it and press submit.

Usage:
  portal_runner.py fill  CASE_ID cases/<id>/forms/<portal>.json [--headed]
  portal_runner.py agent CASE_ID URL --task "Fill the ECC complaint form ..." [--headed]
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHROMIUM = os.environ.get("CHROMIUM_PATH", "/opt/pw-browsers/chromium")
LEDGER = [sys.executable, str(ROOT / "tools/ledger.py")]
FORBIDDEN = re.compile(
    r"\b(submit|send|confirm|pay|place order|finish|complete|trimite|trimitere|confirm[aă]|"
    r"finalizeaz[aă]|pl[aă]te[sș]te|absenden|senden|bezahlen|envoyer|valider|enviar)\b", re.I)

AGENT_RULES = """
HARD RULES (override the task):
- NEVER click any button or link that submits, sends, confirms, pays or finalises (any language).
- NEVER solve or interact with a CAPTCHA. NEVER type passwords or one-time codes; if a login is needed, stop.
- Fill only the values given in the task. If a required value is missing, leave it empty and say so.
- When every field you can fill is filled and the only step left is the final submit, STOP and call done,
  with a list of every field label and the value you entered.
"""


def dossier_value(d: dict, path: str):
    cur = d
    for part in path.split("."):
        cur = cur[int(part)] if isinstance(cur, list) else cur.get(part, "")
    return cur


def render(value: str, d: dict) -> str:
    return re.sub(r"\{([\w.]+)\}", lambda m: str(dossier_value(d, m.group(1))), value)


def finish(case_id: str, portal: str, page_png: Path, page_pdf: Path | None, lines: list[str], url: str):
    case = ROOT / "cases" / case_id
    for f, kind in ((page_png, "screenshot"), (page_pdf, "pdf")):
        if f and f.exists():
            subprocess.run(LEDGER + ["add", case_id, str(f), "--kind", kind, "--source", url], check=True)
    payload = case / "outbox" / f"{portal}.payload.md"
    payload.write_text(
        f"# Form payload: {portal}\nURL: {url}\nStatus: FILLED, NOT SUBMITTED. Requires APPROVE.\n\n"
        + "\n".join(f"- {line}" for line in lines) + f"\n\nScreenshot: {page_png}\n")
    subprocess.run(LEDGER + ["request-approval", case_id, f"form:{portal}", str(payload)], check=True)
    print(f"\nSTOPPED before submit. Review {payload} and the screenshot, then reply APPROVE.")


async def run_fill(a):
    from playwright.async_api import async_playwright

    spec_path = Path(a.spec)
    spec = json.loads(spec_path.read_text())
    portal = spec_path.stem
    d = json.loads((ROOT / "cases" / a.case_id / "case_dossier.json").read_text())
    shots = ROOT / "cases" / a.case_id / "screenshots"
    shots.mkdir(parents=True, exist_ok=True)
    lines = []
    async with async_playwright() as p:
        try:
            browser = await p.chromium.launch(headless=not a.headed)
        except Exception:  # bundled browser missing: use the system Chromium (cloud container path)
            browser = await p.chromium.launch(headless=not a.headed, executable_path=CHROMIUM)
        page = await browser.new_page()
        await page.goto(spec["url"], wait_until="domcontentloaded")
        for i, f in enumerate(spec["fields"]):
            sel = f["selector"]
            if f.get("click"):
                label = (await page.locator(sel).first.inner_text(timeout=5000)).strip()
                if FORBIDDEN.search(label):
                    sys.exit(f"refused to click '{label}': looks like a submit/pay button")
                await page.locator(sel).first.click()
                lines.append(f"clicked: {label}")
            elif "file" in f:
                await page.set_input_files(sel, str(ROOT / f["file"]))
                lines.append(f"{sel}: attached {f['file']}")
            elif "select" in f:
                await page.select_option(sel, render(f["select"], d))
                lines.append(f"{sel}: {render(f['select'], d)}")
            else:
                val = render(f["value"], d)
                await page.fill(sel, val)
                lines.append(f"{sel}: {val}")
            await page.screenshot(path=str(shots / f"{portal}-step{i:02d}.png"))
        png, pdf = shots / f"{portal}-final.png", shots / f"{portal}-final.pdf"
        await page.screenshot(path=str(png), full_page=True)
        try:
            await page.pdf(path=str(pdf))
        except Exception:
            pdf = None  # PDF printing needs headless Chromium
        finish(a.case_id, portal, png, pdf, lines, page.url)
        if a.headed:
            input("Browser left open for your review. Press Enter here to close it... ")
        await browser.close()


async def run_agent(a):
    from browser_use import Agent, Browser, ChatAnthropic

    portal = re.sub(r"\W+", "-", a.url.split("//")[-1])[:60]
    shots = ROOT / "cases" / a.case_id / "screenshots"
    shots.mkdir(parents=True, exist_ok=True)
    browser = Browser(headless=not a.headed, keep_alive=True)
    agent = Agent(task=f"Open {a.url}.\n{a.task}\n{AGENT_RULES}",
                  llm=ChatAnthropic(model=a.model), browser=browser)
    history = await agent.run(max_steps=a.max_steps)
    summary = history.final_result() or "(no summary returned)"
    page = await browser.get_current_page()
    png = shots / f"{portal}-final.png"
    data = await page.screenshot()
    png.write_bytes(data if isinstance(data, bytes) else __import__("base64").b64decode(data))
    finish(a.case_id, portal, png, None, [summary], a.url)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="mode", required=True)
    f = sp.add_parser("fill"); f.add_argument("case_id"); f.add_argument("spec"); f.add_argument("--headed", action="store_true")
    g = sp.add_parser("agent"); g.add_argument("case_id"); g.add_argument("url"); g.add_argument("--task", required=True)
    g.add_argument("--headed", action="store_true"); g.add_argument("--max-steps", type=int, default=40)
    g.add_argument("--model", default="claude-sonnet-5-5")
    a = ap.parse_args()
    asyncio.run(run_fill(a) if a.mode == "fill" else run_agent(a))


if __name__ == "__main__":
    main()
