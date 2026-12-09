#!/usr/bin/env python3
"""reelgen: band photos + a song section -> 1080x1920 story reel (ffmpeg only).
spec JSON: {"id","song","start","dur","photos":[...],"beats":[{"t":0,"text":"..."}],"kicker":"...","out"}
Each photo gets an equal slice with a slow push-in over a blurred fill; beats are boxed captions
shown from t to the next beat; kicker sits at the bottom for the last 3 s. Audio fades in/out.
usage: python3 reelgen.py spec.json [more.json ...]"""
import json, subprocess, sys, textwrap, os, tempfile
FONT = "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf"
W, H, FPS = 1080, 1920, 30

def esc(s):
    return s.replace("\\", "\\\\").replace(":", "\\:").replace("'", "’").replace("%", "\\%")

def render(spec):
    dur, photos = float(spec["dur"]), spec["photos"]
    seg = dur / len(photos)
    inputs, chains = [], []
    for i, p in enumerate(photos):
        inputs += ["-loop", "1", "-t", f"{seg:.3f}", "-i", p]
        n = int(seg * FPS)
        chains.append(
            f"[{i}:v]split[a{i}][b{i}];"
            f"[a{i}]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=30:2,eq=brightness=-0.25[bg{i}];"
            f"[b{i}]scale={W*2}:-2,zoompan=z='min(1+0.0008*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{int(W*0.8)}:fps={FPS}[fg{i}];"
            f"[bg{i}][fg{i}]overlay=0:(H-h)/2-80,trim=duration={seg:.3f},setpts=PTS-STARTPTS,format=yuv420p[v{i}]")
    k = len(photos)
    chains.append("".join(f"[v{i}]" for i in range(k)) + f"concat=n={k}:v=1:a=0[base]")
    beats = spec["beats"]; draws = []
    for j, b in enumerate(beats):
        t0 = b["t"]; t1 = beats[j + 1]["t"] if j + 1 < len(beats) else dur
        lines = textwrap.wrap(b["text"], 20)
        for li, line in enumerate(lines):
            y = 260 + li * 96
            draws.append(f"drawtext=fontfile={FONT}:text='{esc(line)}':fontsize=78:fontcolor=white:box=1:boxcolor=black@0.82:boxborderw=18:x=(w-text_w)/2:y={y}:enable='between(t,{t0},{t1})'")
    if spec.get("kicker"):
        for li, line in enumerate(textwrap.wrap(spec["kicker"], 26)):
            draws.append(f"drawtext=fontfile={FONT}:text='{esc(line)}':fontsize=58:fontcolor=black:box=1:boxcolor=0xe5383b@0.95:boxborderw=16:x=(w-text_w)/2:y={1500+li*80}:enable='gte(t,{dur-3.5})'")
    draws.append(f"drawtext=fontfile={FONT}:text='BLEEDING DEBTS 316':fontsize=36:fontcolor=white@0.85:x=(w-text_w)/2:y=h-150")
    chains.append("[base]" + ",".join(draws) + "[vout]")
    a = len(photos)
    inputs += ["-ss", str(spec["start"]), "-t", f"{dur:.3f}", "-i", spec["song"]]
    chains.append(f"[{a}:a]afade=t=in:d=0.4,afade=t=out:st={dur-1.2}:d=1.2,loudnorm=I=-14:TP=-1.5[aout]")
    out = spec["out"]; os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    cmd = ["ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(chains), "-map", "[vout]", "-map", "[aout]",
           "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", str(FPS),
           "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-t", f"{dur:.3f}", out]
    subprocess.run(cmd, check=True)
    return out

if __name__ == "__main__":
    for f in sys.argv[1:]:
        for s in (json.load(open(f)) if f.endswith(".json") else []):
            print("rendered", render(s))
