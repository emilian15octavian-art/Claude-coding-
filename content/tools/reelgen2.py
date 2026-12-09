#!/usr/bin/env python3
"""reelgen2: full-bleed 9:16 reels cut from the band's own music videos. MIT.
Lip-sync kept (audio and picture from the same timestamps); punch-in zoom changes
on the song's strongest onsets fake a cut every ~1.2-2s; per-reel colour grade;
big centred text from frame 0; last frame matches the first for a clean loop.

spec: [{"id","video","start","dur","grade":"red|teal|mono|magenta|none",
        "onscreen":[{"t":0,"until":2.8,"text":"..","size":96,"y":0.30}],"out"}]
usage: python3 reelgen2.py spec.json
"""
import json, subprocess, sys, os, numpy as np
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
for f in ("/home/user/claude-coding-/content/tools/fonts/InterDisplay-Bold.ttf",
          "/usr/share/fonts/truetype/inter/InterDisplay-Bold.ttf"):
    if os.path.exists(f): FONT = f; break
GRADES = {
    "red": "eq=contrast=1.15:saturation=1.1:gamma=1.15,colorbalance=rs=.35:gs=-.15:bs=-.2:rm=.25:gm=-.1:bm=-.15",
    "teal": "eq=contrast=1.1:saturation=0.8:gamma=1.2,colorbalance=rs=-.2:bs=.25:rm=-.1:bm=.2",
    "mono": "hue=s=0,eq=contrast=1.35:gamma=1.9:brightness=0.04",
    "magenta": "eq=contrast=1.1:saturation=1.3:gamma=1.45,colorbalance=rs=.3:gs=-.3:bs=.3:rm=.2:gm=-.25:bm=.25",
    "lift": "eq=gamma=1.9:contrast=1.08:saturation=1.25,colorbalance=rs=.15:bs=-.05",
    "none": "null"}

def onsets(video, start, dur, n):
    a = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(dur), "-i", video, "-vn",
                      "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True).stdout, np.int16).astype(np.float32)
    h = 800; m = len(a)//h; r = np.sqrt((a[:m*h].reshape(m, h)**2).mean(1)); o = np.maximum(np.diff(r, prepend=r[0]), 0)
    picks = []
    for i in np.argsort(-o):
        t = i*0.1
        if 0.8 < t < dur-0.8 and all(abs(t-p) >= 1.1 for p in picks): picks.append(t)
        if len(picks) >= n: break
    return sorted(picks)

def esc(s): return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "’").replace("%", "\\%")

def wrap(s, n):
    out, line = [], ""
    for w in s.split():
        if len(line) + len(w) + 1 > n and line: out.append(line); line = w
        else: line = (line + " " + w).strip()
    return out + [line]

def render(r):
    v, st, d = r["video"], float(r["start"]), float(r["dur"])
    cuts = [0] + onsets(v, st, d, int(d/1.5)) + [d]
    zooms = [1.0, 1.18, 1.08, 1.28, 1.12, 1.22]
    xs = [0.5, 0.42, 0.58, 0.5, 0.46, 0.54]
    zexpr = "+".join(f"between(t,{a:.2f},{b:.2f})*{zooms[i % len(zooms)]}" for i, (a, b) in enumerate(zip(cuts, cuts[1:])))
    xexpr = "+".join(f"between(t,{a:.2f},{b:.2f})*{xs[i % len(xs)]}" for i, (a, b) in enumerate(zip(cuts, cuts[1:])))
    # crop a 9:16 window from the 1350x1080 source, then zoom in per segment
    vf = [f"crop=ih*9/16:ih:(iw-ih*9/16)/2:0", "scale=1080:1920:flags=lanczos",
          f"scale=w='1080*({zexpr})':h='1920*({zexpr})':eval=frame:flags=bicubic",
          f"crop=1080:1920:'(iw-1080)*({xexpr})':'(ih-1920)*0.4'", GRADES.get(r.get("grade", "none"), "null"),
          "noise=alls=5:allf=t"]
    for o in r["onscreen"]:
        size = o.get("size", 96); lines = wrap(o["text"], o.get("wrap", 16)); y0 = o.get("y", 0.30)*1920
        for k, ln in enumerate(lines):
            vf.append(f"drawtext=fontfile={FONT}:text='{esc(ln)}':fontsize={size}:fontcolor=white:borderw=7:bordercolor=black@0.85:"
                      f"x=(w-text_w)/2:y={y0 + k*size*1.18:.0f}:enable='between(t,{o['t']},{o.get('until', d)})'")
    vf.append("format=yuv420p")
    af = f"afade=t=in:d=0.05,afade=t=out:st={d-0.25}:d=0.25,loudnorm=I=-14:TP=-1.5:LRA=9"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(st), "-t", str(d), "-i", v, "-vf", ",".join(vf), "-af", af,
                    "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-c:a", "aac", "-b:a", "192k",
                    "-movflags", "+faststart", r["out"]], check=True)
    print("rendered", r["out"])

if __name__ == "__main__":
    for r in json.load(open(sys.argv[1])): render(r)
