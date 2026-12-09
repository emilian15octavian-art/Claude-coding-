#!/usr/bin/env bash
# Watch + hear videos for the hive (VID-STORY / VID-STYLE): keyframes, transcript, cut rhythm, beat sync.
# usage: bash scripts/video/study-videos.sh <video file or URL>...   (DIP's PC: point it at the Google Drive for desktop
# folder, e.g. "G:/My Drive/BD316 videos/*.mp4"). Needs: pip install "claude-real-video[whisper]" librosa soundfile
# (both audited in the site repo SECURITY_AUDIT.md). Output: research/video-study/<name>/ (frames/audio stay local,
# git-ignored) + research/video-study/<name>.json (stats, committed). Study ideas, never re-upload others' footage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; OUT="$ROOT/research/video-study"; mkdir -p "$OUT"
grep -qx "research/video-study/\*/" "$ROOT/.gitignore" 2>/dev/null || echo "research/video-study/*/" >> "$ROOT/.gitignore"
PY="${PYTHON:-python3}"
for src in "$@"; do
  name="$(basename "${src%.*}" | tr -c 'A-Za-z0-9._-' '-' | sed 's/-*$//')"
  dir="$OUT/$name"
  CRV_NO_MEMORY="${CRV_NO_MEMORY:-1}" crv "$src" -o "$dir" --overwrite --keep-audio --grid --viewer ${CRV_ARGS:-} >/dev/null
  ffmpeg -loglevel error -y -i "$dir/audio.m4a" -ac 1 -ar 22050 "$dir/audio.wav"  # librosa 1.x reads WAV, not m4a
  src_file="$dir/source.mp4"; [ -f "$src_file" ] || src_file="$src"  # crv keeps a local copy (URLs too)
  # real cuts: ffmpeg scene change > SCENE (default 0.2: 0.3 missed a low-contrast cut in the test clip; 0.15 for flat/animated looks)
  ffmpeg -hide_banner -i "$src_file" -vf "select='gt(scene,${SCENE:-0.2})',showinfo" -an -f null - 2>&1 \
    | grep -o 'pts_time:[0-9.]*' | cut -d: -f2 > "$dir/cuts.txt"
  "$PY" "$ROOT/scripts/video/beats.py" "$dir/cuts.txt" "$dir/audio.wav" > "$OUT/$name.json"
  echo "studied $name -> research/video-study/$name.json ($(grep -o '"cuts_per_min": [0-9.]*' "$OUT/$name.json"))"
done
