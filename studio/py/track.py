#!/usr/bin/env python3
"""Subject tracking for auto-reframe. MIT. Optional: needs opencv-python (pip install opencv-python-headless).
Prints JSON [{"t": seconds, "x": 0..1, "y": 0..1, "faces": n}] sampled every --step seconds.
Faces first (Haar cascade shipped with OpenCV), else the strongest motion centre, else centre."""
import json, sys, argparse
import cv2

ap = argparse.ArgumentParser(); ap.add_argument('video'); ap.add_argument('--step', type=float, default=0.5)
a = ap.parse_args()
cap = cv2.VideoCapture(a.video)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
# Haar faces exist in OpenCV 4.x (requirements pin <5); OpenCV 5 moved them out, then we track motion only
face = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml') if hasattr(cv2, 'CascadeClassifier') else None
out, prev, i, step = [], None, 0, max(1, int(round(fps * a.step)))
while True:
    ok = cap.grab()
    if not ok: break
    if i % step == 0:
        ok, frame = cap.retrieve()
        if not ok: break
        h, w = frame.shape[:2]; s = 320 / w
        small = cv2.resize(frame, (320, int(h * s))); g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        faces = face.detectMultiScale(g, 1.15, 4, minSize=(16, 16)) if face is not None else []
        x = y = 0.5
        if len(faces):
            fx, fy, fw, fh = max(faces, key=lambda f: f[2] * f[3])
            x, y = (fx + fw / 2) / small.shape[1], (fy + fh / 2) / small.shape[0]
        elif prev is not None:
            d = cv2.absdiff(g, prev); _, th = cv2.threshold(d, 25, 255, cv2.THRESH_BINARY)
            m = cv2.moments(th)
            if m['m00'] > 500: x, y = m['m10'] / m['m00'] / small.shape[1], m['m01'] / m['m00'] / small.shape[0]
        prev = g
        out.append({'t': round(i / fps, 3), 'x': round(float(x), 3), 'y': round(float(y), 3), 'faces': int(len(faces))})
    i += 1
json.dump(out, sys.stdout)
