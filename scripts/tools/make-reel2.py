#!/usr/bin/env python3
"""
Reel maker v2 (Bleeding Debts 316 format): audio-reactive vertical Reels built on the 3-step retention structure.

  1. HOOK    (0 – 2.5 s)  a triggering line that stops the scroll
  2. BUILD   (2.5 – 7 s)  the story / tension that keeps them watching
  3. PAYOFF  (7 s – end)  the reveal + the launch ("OUR OWN APP & SITE · 10 DEC") + a LOOP line that leads straight
                          back into the hook, so the Reel replays itself

Audio-reactive effects (from the song itself): the photo pulses with the beat, white flashes on the hardest hits,
live spectrum bars in the band's red, and a progress bar at the top (people stay to see it fill).

Usage:
  python3 scripts/tools/make-reel2.py --photo IMG --audio SONG --start 37 --hook "..." --build "..." \
      --payoff "..." --loop "..." [--days 31] [--seconds 10] --out reel.mp4
"""
import argparse, re, subprocess, textwrap
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

W, H, FPS, SR = 1080, 1920, 30, 22050
BLACK = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
BOLD = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
LOGO = 'public/press/logo/bleeding-debts-316-logo-white-transparent.png'
RED = (27, 18, 181)  # BGR of #b5121b

def clean(t):
    return re.sub(r'[\U0001F000-\U0001FFFF☀-➿️‍]', '', t).strip()

def text_layer(lines, y_center, size=84, font=BLACK, box=(0, 0, 0, 205), color=(255, 255, 255, 255), accent=None):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = ImageFont.truetype(font, size)
    wrapped = []
    for ln in lines:
        wrapped += textwrap.wrap(clean(ln), width=max(8, int(1450 / size))) or ['']
    lh = int(size * 1.24); y0 = int(y_center - lh * len(wrapped) / 2)
    for i, ln in enumerate(wrapped):
        tw = d.textlength(ln, font=f); x = (W - tw) / 2; yy = y0 + i * lh
        if box: d.rounded_rectangle([x - 24, yy - 8, x + tw + 24, yy + lh - 6], radius=16, fill=(accent or box))
        d.text((x, yy), ln, font=f, fill=color)
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGBA2BGRA)

def overlay(frame, layer, alpha=1.0):
    a = layer[..., 3:4].astype(np.float32) / 255.0 * alpha
    frame[:] = (frame * (1 - a) + layer[..., :3] * a).astype(np.uint8)

def main():
    p = argparse.ArgumentParser()
    for k in ['photo', 'audio', 'hook', 'build', 'payoff', 'loop', 'out']: p.add_argument(f'--{k}', required=k in ('photo', 'audio', 'hook', 'out'), default='')
    p.add_argument('--start', type=float, default=0); p.add_argument('--seconds', type=float, default=10); p.add_argument('--days', type=int, default=0)
    o = p.parse_args()
    n = int(o.seconds * FPS)
    # Hook check: one idea, plain words, readable in under 2 seconds
    hw = clean(o.hook).split()
    if len(hw) > 11 or any(len(re.sub(r'[^\w]', '', w)) > 15 for w in hw):
        print(f'⚠️  Hook may be too long or complex ({len(hw)} words): "{o.hook}". Aim for ~10 plain words.')

    # Audio: envelope per frame, onsets (hard hits) and a small spectrum per frame
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', str(o.start), '-t', str(o.seconds), '-i', o.audio, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
    spf = SR // FPS
    env = np.array([np.sqrt(np.mean(x[i * spf:(i + 1) * spf] ** 2) + 1e-9) for i in range(n)])
    env = (env - env.min()) / (env.max() - env.min() + 1e-9)
    bass = []
    for i in range(n):
        seg = x[i * spf:(i + 1) * spf]
        sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 2048)) if len(seg) else np.zeros(1025)
        bass.append(sp[2:12].mean() if len(sp) > 12 else 0); bass[-1] = float(bass[-1])
    bass = np.array(bass); bass = (bass - bass.min()) / (bass.max() - bass.min() + 1e-9)
    onset = np.clip(np.diff(np.r_[bass[0], bass]) * 3, 0, 1)
    BARS = 28; bands = np.unique(np.geomspace(3, 900, BARS + 1).astype(int))
    spec = []
    for i in range(n):
        seg = x[i * spf:(i + 1) * spf]
        sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), 2048)) if len(seg) else np.zeros(1025)
        spec.append([sp[bands[j]:bands[j + 1]].mean() for j in range(len(bands) - 1)])
    spec = np.array(spec); spec = spec / (np.percentile(spec, 98) + 1e-9); spec = np.clip(spec, 0, 1)

    # Background photo (dark, 18 % bigger for pulsing), logo, text layers for the 3 steps
    src = cv2.imread(o.photo); sh, sw = src.shape[:2]
    s = max(W * 1.18 / sw, H * 1.18 / sh); bg = cv2.resize(src, (int(sw * s) + 1, int(sh * s) + 1), interpolation=cv2.INTER_LANCZOS4)
    grad = np.linspace(0, 1, bg.shape[0])[:, None, None]
    shade = 0.55 * np.clip(1 - grad / 0.4, 0, 1) + 0.7 * np.clip((grad - 0.6) / 0.4, 0, 1)
    bg = (bg * (1 - shade) * 0.85).astype(np.uint8)
    logo = cv2.imread(LOGO, cv2.IMREAD_UNCHANGED); lw = int(W * 0.36); logo = cv2.resize(logo, (lw, int(logo.shape[0] * lw / logo.shape[1])), interpolation=cv2.INTER_AREA)
    logo_layer = np.zeros((H, W, 4), np.uint8); ly = H - logo.shape[0] - 120; logo_layer[ly:ly + logo.shape[0], (W - lw) // 2:(W - lw) // 2 + lw] = logo
    t_hook = text_layer([o.hook], int(H * 0.30), size=92)
    t_build = text_layer([o.build], int(H * 0.30), size=74, font=BOLD) if o.build else None
    pay = [o.payoff] if o.payoff else []
    t_pay = text_layer(pay, int(H * 0.25), size=80) if pay else None
    launch = ['OUR OWN APP & SITE', f'10 DECEMBER{f" · {o.days} DAYS" if o.days else ""}']
    t_launch = text_layer(launch, int(H * 0.47), size=66, accent=(181, 18, 27, 235))
    t_loop = text_layer([o.loop], int(H * 0.62), size=56, font=BOLD, box=(0, 0, 0, 170)) if o.loop else None
    t_cta = text_layer(['link in bio'], int(H * 0.70), size=44, font=BOLD, box=None)

    hook_end, build_end = 2.5, 7.0
    enc = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-ss', str(o.start), '-t', str(o.seconds), '-i', o.audio,
                            '-filter_complex', f'[1:a]afade=t=in:d=0.3,afade=t=out:st={o.seconds - 0.6}:d=0.6[a]', '-map', '0:v', '-map', '[a]',
                            '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
                            '-shortest', o.out], stdin=subprocess.PIPE)
    bh, bw = bg.shape[:2]
    for i in range(n):
        t = i / FPS
        z = 1.0 + 0.03 * (i / n) + 0.045 * bass[i]  # slow zoom + beat pulse
        cw, ch = int(W * 1.18 / z), int(H * 1.18 / z)
        cx, cy = bw // 2, int(bh * 0.45)
        x0 = max(0, min(bw - cw, cx - cw // 2)); y0 = max(0, min(bh - ch, cy - ch // 2))
        frame = cv2.resize(bg[y0:y0 + ch, x0:x0 + cw], (W, H), interpolation=cv2.INTER_LINEAR)
        if onset[i] > 0.35:  # flash on hard hits
            frame = cv2.addWeighted(frame, 1 - 0.28 * onset[i], np.full_like(frame, 255), 0.28 * onset[i], 0)
        # spectrum bars (above the logo)
        bars = spec[i]; nb = len(bars); bwid = int(W * 0.8 / nb); x_start = int(W * 0.1); base = H - 330
        for j, v in enumerate(bars):
            hgt = int(8 + v * 160); xx = x_start + j * bwid
            cv2.rectangle(frame, (xx + 3, base - hgt), (xx + bwid - 3, base), RED if j % 2 == 0 else (240, 240, 240), -1)
        overlay(frame, logo_layer)
        # 3 steps
        if t < hook_end: overlay(frame, t_hook)
        elif t < build_end and t_build is not None: overlay(frame, t_build)
        else:
            if t_pay is not None: overlay(frame, t_pay)
            overlay(frame, t_launch, min(1, (t - build_end) * 4))
            if t_loop is not None and t > o.seconds - 2.2: overlay(frame, t_loop)
            overlay(frame, t_cta)
        # progress bar (retention)
        cv2.rectangle(frame, (0, 0), (int(W * (i + 1) / n), 14), RED, -1)
        enc.stdin.write(frame.tobytes())
    enc.stdin.close(); enc.wait()
    print('Reel written:', o.out)

if __name__ == '__main__':
    main()
