#!/usr/bin/env python3
"""Render an Automation Map (automation-map.json) as one HTML page you can open or share.

Inputs:  <automation-map.json>   the file RUN THE ALGORITHM writes
         [out.html]              default: automation-map.html next to the JSON
         --dry-run               check the JSON and print a summary, write nothing
"""
import html
import json
import os
import sys

VERDICTS = {
    "DELETE": ("Stop doing it", "#cf222e", "#ffebe9"),
    "HAND-RUN FIRST": ("Run it by hand first", "#9a6700", "#fff8c5"),
    "KEEP BY HAND": ("Keep it by hand", "#57606a", "#f6f8fa"),
    "AUTOMATE": ("Turn into an agent", "#1a7f37", "#dafbe1"),
}
PROV_TAG = " <span class='est'>provisional</span>"
RUNGS = {1: "By hand", 2: "Written steps", 3: "Skill you trigger", 4: "Agent on its own"}

CSS = """
*{box-sizing:border-box}body{margin:0;background:#ffffff;color:#1f2328;font:15px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}
main{max-width:1040px;margin:0 auto;padding:40px 24px 64px}
h1{font-size:34px;line-height:1.2;margin:0 0 6px;letter-spacing:-.5px}h2{font-size:20px;margin:40px 0 12px}
.sub{color:#57606a;margin:0 0 24px}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.stat{border:1px solid #d0d7de;border-radius:12px;padding:14px 16px}.stat b{display:block;font-size:30px;letter-spacing:-.5px}
.stat span{color:#57606a;font-size:13px}.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.card{border:1px solid #d0d7de;border-radius:12px;padding:14px 16px;background:#fff}
.card h3{margin:0 0 6px;font-size:16px}.card p{margin:4px 0;color:#32383f;font-size:14px}
.k{color:#57606a;font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-top:8px}
.list{margin:0;padding-left:18px}.list li{margin:4px 0}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid #d0d7de;vertical-align:top}
th{color:#57606a;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
.pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap}
.est{color:#57606a;font-size:12px}.moves li{margin:6px 0}
@media (max-width:760px){.stats,.cols{grid-template-columns:1fr 1fr}table{font-size:13px}}
"""


def esc(x):
    return html.escape(str(x))


def pill(v):
    label, fg, bg = VERDICTS.get(v, (v, "#57606a", "#f6f8fa"))
    return f'<span class="pill" style="color:{fg};background:{bg}">{esc(label)}</span>'


def hours(x):
    return "unknown" if x is None else f"{x:g}"


ORDER = {"DELETE": 0, "AUTOMATE": 1, "HAND-RUN FIRST": 2, "KEEP BY HAND": 3}


def prov(x):
    return bool(x.get("provisional")) or "provisional" in str(x.get("reason", "")).lower()


def render(m):
    jobs = m.get("jobs", [])
    listed = sum(j.get("hours_per_week") or 0 for j in jobs)
    total = m.get("hours_per_week_total") or listed
    back = sum(j.get("hours_back_per_week") or 0 for j in jobs if j["verdict"] in ("DELETE", "AUTOMATE"))
    back_prov = sum(j.get("hours_back_per_week") or 0 for j in jobs if j["verdict"] in ("DELETE", "AUTOMATE") and prov(j))
    agents_prov = sum(1 for a in m.get("agents", []) if a.get("provisional"))
    stop = [j for j in jobs if j["verdict"] == "DELETE"]
    first = [j for j in jobs if j["verdict"] == "HAND-RUN FIRST"]
    keep = [j for j in jobs if j["verdict"] == "KEEP BY HAND"]
    agents = m.get("agents", [])
    any_est = any(j.get("estimate") for j in jobs)
    sub = [f"{len(jobs)} weekly jobs audited", esc(m.get("date", ""))]
    note = ""
    if m.get("core_work") or "hours_not_listed" in m:
        hn = m.get("hours_not_listed")
        what = esc(m.get("core_work") or "Core work")
        note = (f"<p class='sub' style='margin-top:12px'>Not audited: {what}"
                + (f" ({hours(hn)} h a week)" if hn is not None else " (hours unknown)") + ".</p>")
    out = [f"<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
           f"<title>Automation Map: {esc(m['business'])}</title><style>{CSS}</style></head><body><main>",
           f"<h1>Automation Map: {esc(m['business'])}</h1>",
           f"<p class='sub'>{' · '.join(sub)}</p>",
           "<div class='stats'>",
           f"<div class='stat'><b>{total:g} h</b><span>of listed weekly jobs</span></div>",
           f"<div class='stat'><b>{back:g} h</b><span>back each week from stopping and automating"
           + (f" ({back_prov:g} h provisional)" if back_prov else "") + "</span></div>",
           f"<div class='stat'><b>{len(stop)}</b><span>jobs to stop doing</span></div>",
           f"<div class='stat'><b>{len(agents)}</b><span>agents to build"
           + (f" ({agents_prov} provisional)" if agents_prov else "") + "</span></div>",
           "</div>", note]
    if agents:
        out.append("<h2>Agents to build, in order</h2><div class='cols'>")
        for a in agents:
            out.append(f"<div class='card'><h3>{esc(a['role'])}{PROV_TAG if a.get('provisional') else ''}</h3><p>{esc(a['job'])}</p>"
                       f"<div class='k'>Starts when</div><p>{esc(a['trigger'])}</p>"
                       f"<div class='k'>A person approves</div><p>{esc('; '.join(x[:1].lower() + x[1:] for x in a.get('person_approves', [])) or 'nothing outward')}</p>"
                       f"<div class='k'>Works when</div><p>{esc(a['success_number'])}</p>"
                       f"<div class='k'>Cost cap</div><p>{esc(a['cost_cap'])}</p></div>")
        out.append("</div>")
    else:
        out.append("<h2>No agent is ready yet</h2><p class='sub'>No job has passed the automation check. "
                   "The next moves below say the fastest way to qualify one.</p>")

    def card(title, rows, with_hours=False):
        items = "".join(f"<li>{esc(j['name'])}" + (f" <span class='est'>({hours(j.get('hours_per_week'))} h)</span>" if with_hours else "") + "</li>"
                        for j in rows)
        return f"<div class='card'><h3>{title}</h3><ul class='list'>{items or '<li>None</li>'}</ul></div>"

    out.append("<div class='cols' style='margin-top:12px'>")
    out.append(card("Stop doing", stop, True))
    out.append(card("Run by hand first", first))
    out.append(card("Keep by hand", keep))
    out.append("</div>")
    if m.get("next_moves"):
        out.append("<div class='card' style='margin-top:12px'><h3>Next moves</h3><ol class='list moves'>"
                   + "".join(f"<li>{esc(x)}</li>" for x in m["next_moves"]) + "</ol></div>")
    out.append("<h2>Every job" + (" <span class='est'>(est. marks an estimate)</span>" if any_est else "") + "</h2><table><thead><tr><th>Job</th><th>Owner</th><th>Hours/wk</th><th>Verdict</th>"
               "<th>Ladder</th><th>Hours back</th><th>Why</th></tr></thead><tbody>")
    for j in sorted(jobs, key=lambda j: (ORDER.get(j["verdict"], 9), prov(j), -(j.get("hours_back_per_week") or 0))):
        now, nxt = j.get("rung_now"), j.get("rung_next")
        ladder = f"{RUNGS.get(now, '-')}" + (f" → {RUNGS.get(nxt)}" if nxt else "")
        est = " <span class='est'>est.</span>" if j.get("estimate") else ""
        out.append(f"<tr><td>{esc(j['name'])}{est}</td><td>{esc(j.get('owner', ''))}</td><td>{hours(j.get('hours_per_week'))}</td>"
                   f"<td>{pill(j['verdict'])}{PROV_TAG if prov(j) else ''}</td><td>{esc(ladder)}</td><td>{hours(j.get('hours_back_per_week'))}</td><td>{esc(j.get('reason', ''))}</td></tr>")
    out.append("</tbody></table></main></body></html>\n")
    return "\n".join(out)


def main():
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    if not args:
        print(__doc__)
        return 2
    m = json.load(open(args[0], encoding="utf-8"))
    for key in ("business", "jobs"):
        if key not in m:
            print(f"missing '{key}' in {args[0]}")
            return 1
    bad = [j.get("name") for j in m["jobs"] if j.get("verdict") not in VERDICTS]
    if bad:
        print(f"unknown verdict on: {', '.join(map(str, bad))}")
        return 1
    out = args[1] if len(args) > 1 else os.path.join(os.path.dirname(os.path.abspath(args[0])), "automation-map.html")
    if "--dry-run" in sys.argv:
        print(f"ok: {len(m['jobs'])} jobs, {len(m.get('agents', []))} agents; would write {out}")
        return 0
    with open(out, "w", encoding="utf-8") as fh:
        fh.write(render(m))
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
