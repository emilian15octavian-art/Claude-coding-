#!/usr/bin/env python3
"""viralgate: pre-post gate for Reels/Shorts. MIT. Stdlib + numpy + ffmpeg.

Blocks a post unless it is (1) NEW versus our own posting history, (2) passes the
known ranking signals of short-form feeds, and (3) is relatable to a stranger.

Signals used (public statements by Instagram/YouTube/TikTok, 2024-2026):
  watch time + rewatch, sends per reach, likes per reach, originality (no repost/
  watermark, no recycled template), full-screen 9:16, hook in the first second.

usage:
  python3 -I viralgate.py cand.json --history ig_hist.json --thumbs thumbs/ [--json]
cand.json: [{"id","video","hook","onscreen":[{"t":0,"text":".."}],
             "caption","hashtags":[..],"cta":"comment|save|send|rewatch|follow"}]
ig_hist.json: [{"id","ts","type","cap","views","reach","shares","saved",
                "ig_reels_avg_watch_time"}]  (export: see SKILL.md)
"""
import json, os, re, subprocess, sys, difflib
from statistics import mean
import numpy as np

SITE = re.compile(r"10 dec|bleedingdebts316\.com", re.I)  # site is live since 10 Dec: the URL line counts
VIEWER = re.compile(r"\b(you|your|you're|pov|if you|when you|ever)\b", re.I)
SELF = re.compile(r"\b(we|our|us|band|bleeding debts|romania\w*|our song|new song|riff|track)\b", re.I)
CURIO = re.compile(r"\b(why|how|nobody|until|wait|doesn't|don't|never|but|secret|before|stop)\b|\?|0:\d\d", re.I)
EMO = re.compile(r"\b(mistake|warn\w*|alone|tired|pray\w*|fear|lost|regret|loop|past|faith|doubt|angry|quit|again|hurt|heal\w*|grandm\w*|mom|dad|friend|job|work)\b", re.I)
CTA_PAT = {"send": r"\bsend (this|it)\b", "save": r"\bsave (this|it)\b", "tag": r"\btag\b",
           "rate": r"\brate\b|1 to 10|1-10", "comment": r"comment|tell us|below|👇", "follow": r"\bfollow\b"}

def words(s): return re.findall(r"[a-z0-9']+", s.lower())
def ngrams(s, n): w = words(s); return {" ".join(w[i:i+n]) for i in range(len(w)-n+1)}
def jacc(a, b): return len(a & b) / max(1, len(a | b))

def ff_gray(path, t, w=64, h=114):
    out = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t), "-i", path, "-frames:v", "1",
                          "-vf", f"scale={w}:{h},format=gray", "-f", "rawvideo", "-"], capture_output=True).stdout
    return np.frombuffer(out, np.uint8).reshape(h, w).astype(np.float32) if len(out) == w*h else None

def dhash(img):
    if img is None: return None
    small = img[::max(1, img.shape[0]//9)][:9, ::max(1, img.shape[1]//9)][:, :9]
    return (small[:, 1:] > small[:, :-1]).flatten()

def img_gray(path, w=64, h=114):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-frames:v", "1", "-vf", f"scale={w}:{h},format=gray",
                          "-f", "rawvideo", "-"], capture_output=True).stdout
    return np.frombuffer(out, np.uint8).reshape(h, w).astype(np.float32) if len(out) == w*h else None

def probe(path):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path],
                                  capture_output=True, text=True).stdout)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    return int(v["width"]), int(v["height"]), float(j["format"]["duration"])

def lufs(path):
    e = subprocess.run(["ffmpeg", "-i", path, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", e); return float(m[-1]) if m else None

def rms_series(path):
    a = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"],
                                     capture_output=True).stdout, np.int16).astype(np.float32)
    h = 2000; n = len(a)//h
    return np.sqrt((a[:n*h].reshape(n, h)**2).mean(1)) if n else np.zeros(1)

def scene_cuts(path):
    e = subprocess.run(["ffmpeg", "-i", path, "-vf", "select='gt(scene,0.25)',showinfo", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    return len(re.findall(r"pts_time:", e))

def letterboxed(path, dur):
    """True if top/bottom bands are dead (black or blurred fill) vs the centre."""
    bad = 0; n = 0
    for t in (dur*0.2, dur*0.5, dur*0.8):
        g = ff_gray(path, t, 108, 192)
        if g is None: continue
        n += 1
        edge = lambda r: float(np.abs(np.diff(r, axis=1)).mean() + np.abs(np.diff(r, axis=0)).mean())
        top, mid, bot = edge(g[:40]), edge(g[70:122]), edge(g[-40:])
        dead = lambda r: r.std() < 6  # flat black/blurred band
        if (dead(g[:40]) and dead(g[-40:])) or (min(top, bot) < 0.25*mid and max(g[:40].mean(), g[-40:].mean()) < 12): bad += 1
    return n and bad >= 2

def history_priors(hist):
    reels = [h for h in hist if h.get("type") == "REELS" and h.get("views") is not None]
    def avg(f):
        v = [h["views"] for h in reels if f(h["cap"].split("\n")[0])]; return (round(mean(v)) if v else None, len(v))
    return {"viewer_first_line": avg(lambda s: bool(VIEWER.search(s))),
            "self_first_line": avg(lambda s: bool(SELF.search(s)) and not VIEWER.search(s)),
            "all_reels": (round(mean(h["views"] for h in reels)) if reels else None, len(reels)),
            "avg_watch_s": round(mean(h.get("ig_reels_avg_watch_time") or 0 for h in reels)/1000, 1) if reels else None,
            "share_rate": round(sum(h.get("shares") or 0 for h in reels)/max(1, sum(h.get("reach") or 0 for h in reels))*100, 2)}

def exam(c, hist, thumbs):
    S = {}; fails = []; fixes = []
    caps = [h.get("cap") or "" for h in hist]
    # ---------- 1 NOVELTY (25) ----------
    first_lines = [x.split("\n")[0][:140] for x in caps]
    hw = words(c["hook"])
    hs = max([max(difflib.SequenceMatcher(None, hw, words(f)[:len(hw)+4]).ratio(), jacc(ngrams(c["hook"], 2), ngrams(f, 2)))
              for f in first_lines] or [0])
    cap_body = c["caption"].split("#")[0]
    seen = {}
    for x in caps:
        for g in ngrams(x.split("#")[0], 4): seen[g] = seen.get(g, 0) + 1
    rep = sorted(g for g in ngrams(cap_body, 4) if seen.get(g, 0) >= 2 and not SITE.search(g) and "bleedingdebts316" not in g)
    vis = None
    if thumbs and os.path.isdir(thumbs):
        cand = [dhash(ff_gray(c["video"], t)) for t in (0.3, 3, 7)]
        hh = [dhash(img_gray(os.path.join(thumbs, f))) for f in os.listdir(thumbs)]
        d = [int((a != b).sum()) for a in cand if a is not None for b in hh if b is not None]
        vis = min(d) if d else None
    nov = 25
    if hs > 0.55: nov -= 12; fails.append(f"hook too close to a past post (sim {hs:.2f})")
    elif hs > 0.40: nov -= 5; fixes.append(f"hook is {hs:.2f} similar to an old opener; reword")
    if rep: nov -= min(10, 2*len(rep)); fixes.append(f"recycled caption phrases: {rep[:5]}")
    if vis is not None and vis <= 6: nov -= 8; fixes.append(f"frame looks like an old thumbnail (dHash {vis})")
    S["novelty"] = max(0, nov)
    # ---------- 2 ALGORITHM (40) ----------
    alg = 40
    w, h, dur = probe(c["video"])
    if (w, h) != (1080, 1920): alg -= 6; fixes.append(f"render 1080x1920, got {w}x{h}")
    lum = [g.mean() for g in (ff_gray(c["video"], dur*k) for k in (0.05, 0.3, 0.55, 0.8)) if g is not None]
    if lum and mean(lum) < 55: alg -= 8; fails.append(f"too dark (mean luma {mean(lum):.0f}/255); faces must read on a phone")
    if letterboxed(c["video"], dur): alg -= 10; fails.append("letterbox/blurred bars: footage must fill the 9:16 frame")
    if not (6 <= dur <= 20): alg -= 4; fixes.append(f"length {dur:.1f}s; 7-15s loops best for a small account")
    on = sorted(c.get("onscreen", []), key=lambda x: x["t"])
    if not on or on[0]["t"] > 0.3: alg -= 8; fails.append("hook text must be on screen at 0.0s")
    f0, f1 = ff_gray(c["video"], 0.05), ff_gray(c["video"], 0.9)
    motion = float(np.abs(f0 - f1).mean()) if f0 is not None and f1 is not None else 0
    if motion < 6: alg -= 4; fixes.append(f"first second is static (motion {motion:.1f}); open on movement")
    cuts = scene_cuts(c["video"]); shot = dur/(cuts+1)
    if shot > 3.0: alg -= 4; fixes.append(f"avg shot {shot:.1f}s; cut or punch-in every 1-2s")
    lp = dhash(ff_gray(c["video"], max(0, dur-0.1))); fp = dhash(f0)
    loopd = int((lp != fp).sum()) if lp is not None and fp is not None else 64
    r = rms_series(c["video"]); hot = float(r[:2].mean()/max(1e-6, r.mean()))
    if hot < 0.6: alg -= 4; fixes.append(f"audio starts quiet ({hot:.2f}x avg); start on a hit")
    L = lufs(c["video"])
    if L is None or not (-16.5 <= L <= -11): alg -= 3; fixes.append(f"loudness {L} LUFS; target -14")
    tags = c.get("hashtags", [])
    if not (3 <= len(tags) <= 5): alg -= 2; fixes.append("use 3-5 hashtags")
    if not SITE.search(c["caption"]): alg -= 5; fails.append("caption missing the site line (bleedingdebts316.com)")
    recent = " ".join(caps[:6]).lower()
    cta = c.get("cta", "")
    if cta in CTA_PAT and len(re.findall(CTA_PAT[cta], recent)) >= 2: alg -= 3; fixes.append(f"CTA '{cta}' used in recent posts; rotate")
    S["algorithm"] = max(0, alg)
    # ---------- 3 RELATABILITY (25) ----------
    hk = c["hook"]; rel = 5
    if VIEWER.search(hk): rel += 7
    if SELF.search(hk): rel -= 5; fixes.append("hook talks about us; make it about the viewer")
    if EMO.search(hk + " " + " ".join(x["text"] for x in on)): rel += 6
    if CURIO.search(hk): rel += 4
    if len(words(hk)) <= 12: rel += 3
    else: fixes.append("hook over 12 words")
    S["relatability"] = max(0, min(25, rel))
    # ---------- 4 SHAREABILITY (10) ----------
    sh = 3
    if re.search(r"\?", cap_body): sh += 3
    if cta in ("send", "save", "comment", "rewatch"): sh += 2
    if re.search(r"\b(who|someone|friend|person)\b", cap_body, re.I): sh += 2
    S["shareability"] = min(10, sh)
    tot = sum(S.values())
    return {"id": c["id"], "scores": S, "total": tot, "pass": tot >= 75 and not fails,
            "fails": fails, "fixes": fixes, "metrics": {"hook_sim": round(hs, 2), "thumb_dhash_min": vis,
            "motion0": round(motion, 1), "luma": round(mean(lum)) if lum else None, "shots": cuts+1, "loop_dhash": loopd, "lufs": L, "dur": round(dur, 1)}}

if __name__ == "__main__":
    a = sys.argv
    hist = json.load(open(a[a.index("--history")+1])) if "--history" in a else []
    thumbs = a[a.index("--thumbs")+1] if "--thumbs" in a else None
    print(json.dumps({"history_priors": history_priors(hist)}))
    ok = True
    for c in json.load(open(a[1])):
        r = exam(c, hist, thumbs); ok &= r["pass"]; print(json.dumps(r, ensure_ascii=False))
    sys.exit(0 if ok else 1)
