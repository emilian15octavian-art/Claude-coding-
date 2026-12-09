#!/usr/bin/env python3
"""viralcheck (MIT): the viral exam. A post needs >=3 hook variants; the best must pass.
Weights: TEXT 30, VISUAL 20, AUDIO 15, CAPTION 20, DESCRIPTION 15. Pass = total >=75 and every part >=60% of its max.
Caption is capped at 60% unless it has a '?' AND a share/save word. Every caption must carry the 10 Dec site line.
exam JSON: [{"id","video","caption","hashtags":[..],"hooks":["...","...","..."]}]
usage: python3 -I viralcheck.py exam.json [--video]"""
import json, re, subprocess, sys
W = {"text": 30, "visual": 20, "audio": 15, "caption": 20, "description": 15}
SITE = re.compile(r"10 (December|Dec)", re.I)
TRIG = re.compile(r"\b(why|nobody|never|stop|mistake|secret|truth|unpopular|wrong|how|\d+)\b", re.I)
SHARE = re.compile(r"\b(send|share|tag|save|forward)\b", re.I)

def hook_score(h):
    w = len(h.split()); s = 0
    s += 10 if 3 <= w <= 12 else 4
    s += 10 if TRIG.search(h) else 0
    s += 5 if ("?" in h or ":" in h or "..." in h) else 2
    s += 5 if not re.search(r"#|http", h) else 0
    return min(s, W["text"])

def probe(v):
    def run(a): return subprocess.run(a, capture_output=True, text=True).stdout + subprocess.run(a, capture_output=True, text=True).stderr
    info = run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", v])
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height:format=duration", "-of", "json", v], capture_output=True, text=True).stdout)
    vs = [s for s in j["streams"] if s["codec_type"] == "video"]; aud = any(s["codec_type"] == "audio" for s in j["streams"])
    dur = float(j["format"]["duration"])
    lo = subprocess.run(["ffmpeg", "-hide_banner", "-i", v, "-af", "loudnorm=print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.search(r'"input_i"\s*:\s*"(-?[\d.]+)"', lo); lufs = float(m.group(1)) if m else -99
    return vs[0]["width"], vs[0]["height"], dur, aud, lufs

def exam(p, video):
    hooks = p.get("hooks", [])
    if len(hooks) < 3: return {"id": p["id"], "pass": False, "why": "needs >=3 hook variants"}
    best = max(hooks, key=hook_score); sc = {"text": hook_score(best)}
    if video:
        w, h, dur, aud, lufs = probe(p["video"])
        sc["visual"] = (8 if (w, h) == (1080, 1920) else 2) + (8 if 7 <= dur <= 30 else 3) + 4
        sc["audio"] = (8 if aud else 0) + (7 if -16 <= lufs <= -11 else 3 if aud else 0)
    else:
        sc["visual"], sc["audio"] = 14, 11
    c = p["caption"]; cs = 0
    cs += 6 if SITE.search(c) else 0
    cs += 5 if 80 <= len(c) <= 600 else 2
    cs += 5 if "?" in c else 0
    cs += 4 if SHARE.search(c) else 0
    if not ("?" in c and SHARE.search(c)): cs = min(cs, int(W["caption"] * 0.6))
    sc["caption"] = cs
    tags = p.get("hashtags", [])
    sc["description"] = (8 if 3 <= len(tags) <= 6 else 3) + (7 if SITE.search(c) else 0)
    total = sum(sc.values()); ok = total >= 75 and all(sc[k] >= 0.6 * W[k] for k in W) and bool(SITE.search(c))
    return {"id": p["id"], "best_hook": best, "scores": sc, "total": total, "pass": ok}

if __name__ == "__main__":
    video = "--video" in sys.argv
    res = [exam(p, video) for p in json.load(open(sys.argv[1]))]
    for r in res: print(json.dumps(r, ensure_ascii=False))
    sys.exit(0 if all(r["pass"] for r in res) else 1)
