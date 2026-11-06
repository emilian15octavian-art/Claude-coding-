#!/usr/bin/env python3
"""Second-pass enhancement for gallery photos, grouped by photo session.

For every session: gentle denoise (strength from the measured noise), local contrast (CLAHE),
a shared colour grade (each photo's colour cast and tone pulled halfway toward the session's
average, so a session looks like one shoot), light sharpening and a soft vignette.

Usage: python3 scripts/tools/enhance-gallery.py <out_dir> <set>=<ids,comma,separated> ...
"""
import sys, os, cv2, numpy as np

SRC = 'src/assets/images/gallery'
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
sets = {k: v.split(',') for k, v in (a.split('=') for a in sys.argv[2:])}

def noise_sigma(img):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    lap = cv2.Laplacian(g, cv2.CV_32F)
    return float(np.median(np.abs(lap - np.median(lap))) * 1.4826 / 2.5)

def lab(img): return cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)

for name, ids in sets.items():
    imgs = {i: cv2.imread(f'{SRC}/bd316-{i}.jpg') for i in ids}
    labs = {i: lab(im) for i, im in imgs.items()}
    # session targets: mean colour (a, b) of mid-tones, and median tone percentiles
    ab = np.median([[l[..., 1][(l[..., 0] > 40) & (l[..., 0] < 215)].mean(), l[..., 2][(l[..., 0] > 40) & (l[..., 0] < 215)].mean()] for l in labs.values()], axis=0)
    p = np.median([np.percentile(l[..., 0], [2, 50, 98]) for l in labs.values()], axis=0)
    for i, im in imgs.items():
        s = noise_sigma(im)
        h = float(np.clip(s * 0.9, 2, 9))
        im = cv2.fastNlMeansDenoisingColored(im, None, h, h * 0.8, 5, 17)
        L = lab(im)
        # tone: pull 2/50/98 percentiles halfway to the session's, keep blacks deep
        q = np.percentile(L[..., 0], [2, 50, 98]); t = q + (p - q) * 0.5
        t[0] = min(t[0], q[0] + 4)
        L[..., 0] = np.interp(L[..., 0], [0, q[0], q[1], q[2], 255], [0, t[0], t[1], t[2], 255])
        # colour: shift cast halfway to the session average (mid-tones only, faded at the extremes)
        mid = (L[..., 0] > 40) & (L[..., 0] < 215)
        w = np.clip(np.minimum(L[..., 0], 255 - L[..., 0]) / 60, 0, 1)
        for c, target in ((1, ab[0]), (2, ab[1])):
            L[..., c] += (target - L[..., c][mid].mean()) * 0.5 * w
        L = np.clip(L, 0, 255).astype(np.uint8)
        L[..., 0] = cv2.createCLAHE(clipLimit=1.6, tileGridSize=(8, 8)).apply(L[..., 0])
        im = cv2.cvtColor(L, cv2.COLOR_LAB2BGR)
        # light unsharp mask
        blur = cv2.GaussianBlur(im, (0, 0), 1.2)
        im = cv2.addWeighted(im, 1.35, blur, -0.35, 0)
        # soft vignette (8 %)
        hh, ww = im.shape[:2]
        y, x = np.ogrid[:hh, :ww]
        d = np.sqrt(((x - ww / 2) / (ww / 2)) ** 2 + ((y - hh / 2) / (hh / 2)) ** 2) / np.sqrt(2)
        im = np.clip(im * (1 - 0.08 * d[..., None] ** 2), 0, 255).astype(np.uint8)
        cv2.imwrite(f'{out}/bd316-{i}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 93, cv2.IMWRITE_JPEG_OPTIMIZE, 1])
        print(name, i, f'noise={s:.1f} h={h:.1f}')
