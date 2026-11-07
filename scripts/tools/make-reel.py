#!/usr/bin/env python3
"""
Reel maker: turns a photo + a trending text format + a song clip into a vertical 9:16 Reel (1080x1920, MP4, H.264/AAC),
ready for Instagram Reels, TikTok, YouTube Shorts and the Cross 316 Studio.

Formats (the text appears in beats, like the popular templates):
  pov        "POV: <text>"                         countdown  "<N> DAYS" + text
  nobody     "Nobody:" / "Me: <text>"               tellme     "Tell me you're <x> without telling me"
  lyric      a quote card with a lyric line          rate       "Rate this riff 1-10 👇"          drop       hook text, then a second line exactly on the drop (--at)
Usage:
  python3 scripts/tools/make-reel.py --photo IMG --format pov --text "..." [--text2 "..."] [--audio SONG --start 45]
         [--seconds 9] --out reel.mp4
The photo slowly zooms (Ken Burns), the logo sits at the bottom, a dark gradient keeps text readable.
"""
import argparse, subprocess, tempfile, os, textwrap, re
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1080, 1920
BOLD = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
SEMI = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
LOGO = 'public/press/logo/bleeding-debts-316-logo-white-transparent.png'

def card(lines, size=86, font=BOLD, box=True, y=None):
    """A transparent 1080x1920 layer with centred text lines (white, black box behind each line, like Reels captions)."""
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); f = ImageFont.truetype(font, size)
    wrapped = []
    # The caption font has no emoji: drop them on screen (they stay in the post caption)
    lines = [re.sub(r'[\U0001F000-\U0001FFFF\u2600-\u27BF\uFE0F\u200D]', '', ln).strip() for ln in lines]
    for ln in lines:
        wrapped += textwrap.wrap(ln, width=max(8, int(1500 / size))) or ['']
    lh = int(size * 1.25); total = lh * len(wrapped); y0 = y if y is not None else int(H * 0.30 - total / 2)
    for i, ln in enumerate(wrapped):
        tw = d.textlength(ln, font=f); x = (W - tw) / 2; yy = y0 + i * lh
        if box: d.rounded_rectangle([x - 26, yy - 10, x + tw + 26, yy + lh - 6], radius=18, fill=(0, 0, 0, 200))
        d.text((x, yy), ln, font=f, fill=(255, 255, 255, 255))
    return im

AT = 3.0  # when the second line appears in the 'drop' format (set with --at, e.g. the song's drop)

def beats(fmt, text, text2):
    if fmt == 'pov': return [(0, ['POV:']), (0.6, ['POV:', text])]
    if fmt == 'nobody': return [(0, ['Nobody:']), (1.2, ['Nobody:', '', f'Me: {text}'])]
    if fmt == 'countdown': return [(0, [text2 or '']), (0.8, [text2 or '', text])]
    if fmt == 'tellme': return [(0, [f"Tell me you're {text}"]), (1.4, [f"Tell me you're {text}", 'without telling me'])]
    if fmt == 'lyric': return [(0.3, [f'“{text}”']), (2.5, [f'“{text}”', '', f'— {text2}' if text2 else ''])]
    if fmt == 'rate': return [(0, [text]), (2.0, [text, '', 'Rate it 1-10 👇'])]
    if fmt == 'drop': return [(0, [text]), (AT, [text2])]
    return [(0, [text])]

def main():
    a = argparse.ArgumentParser()
    a.add_argument('--photo', required=True); a.add_argument('--format', default='pov'); a.add_argument('--text', default='')
    a.add_argument('--text2', default=''); a.add_argument('--audio'); a.add_argument('--start', type=float, default=0)
    a.add_argument('--seconds', type=float, default=9); a.add_argument('--out', required=True)
    a.add_argument('--at', type=float, default=3.0)
    o = a.parse_args()
    global AT; AT = o.at
    tmp = tempfile.mkdtemp()
    # Background: photo cover-cropped to 9:16 with a soft blurred fill, dark gradient at top and bottom
    src = Image.open(o.photo).convert('RGB'); sw, sh = src.size
    # 15% margin for the slow zoom
    s = max(W * 1.15 / sw, H * 1.15 / sh); bg = src.resize((int(sw * s), int(sh * s)), Image.LANCZOS)
    bx, by = (bg.width - int(W * 1.15)) // 2, int((bg.height - int(H * 1.15)) * 0.3)
    bg = bg.crop((bx, by, bx + int(W * 1.15), by + int(H * 1.15)))
    grad = Image.new('L', (1, bg.height)); gp = grad.load()
    for yy in range(bg.height):
        t = yy / bg.height; gp[0, yy] = int(255 * (0.55 * max(0, 1 - t / 0.35) + 0.75 * max(0, (t - 0.65) / 0.35)))
    shade = Image.new('RGB', bg.size, (0, 0, 0)); bg = Image.composite(shade, bg, grad.resize(bg.size))
    bg.save(f'{tmp}/bg.jpg', quality=95)
    # Logo layer
    logo = Image.open(LOGO).convert('RGBA'); lw = int(W * 0.40); logo = logo.resize((lw, int(logo.height * lw / logo.width)), Image.LANCZOS)
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); lay.alpha_composite(logo, ((W - lw) // 2, H - logo.height - 150)); lay.save(f'{tmp}/logo.png')
    # Text beats
    bs = beats(o.format, o.text, o.text2)
    for i, (_, lines) in enumerate(bs): card(lines).save(f'{tmp}/t{i}.png')
    # ffmpeg: Ken Burns zoom on the photo, logo, text beats switching on time, song clip with fades
    fps = 30; n = int(o.seconds * fps)
    inputs = ['-loop', '1', '-i', f'{tmp}/bg.jpg', '-i', f'{tmp}/logo.png'] + sum([['-i', f'{tmp}/t{i}.png'] for i in range(len(bs))], [])
    flt = [f"[0:v]scale={int(W*1.15)}:{int(H*1.15)},zoompan=z='min(1+0.0009*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s={W}x{H}:fps={fps}[bg]", '[bg][1:v]overlay=0:0[v0]']
    last = 'v0'
    for i, (t0, _) in enumerate(bs):
        t1 = bs[i + 1][0] if i + 1 < len(bs) else o.seconds + 1
        flt.append(f"[{last}][{i+2}:v]overlay=0:0:enable='between(t,{t0},{t1})'[v{i+1}]"); last = f'v{i+1}'
    cmd = ['ffmpeg', '-y', '-loglevel', 'error'] + inputs
    if o.audio:
        cmd += ['-ss', str(o.start), '-t', str(o.seconds), '-i', o.audio]
        flt.append(f"[{len(bs)+2}:a]afade=t=in:d=0.4,afade=t=out:st={o.seconds-0.8}:d=0.8[a]")
    cmd += ['-filter_complex', ';'.join(flt), '-map', f'[{last}]'] + (['-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] if o.audio else [])
    cmd += ['-t', str(o.seconds), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-crf', '20', '-r', str(fps), '-movflags', '+faststart', o.out]
    subprocess.run(cmd, check=True)
    print('Reel written:', o.out)

if __name__ == '__main__':
    main()
