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
  "$PY" "$ROOT/scripts/video/beats.py" "$dir/frames.json" "$dir/audio.wav" > "$OUT/$name.json"
  echo "studied $name -> research/video-study/$name.json ($(grep -o '"cuts_per_min": [0-9.]*' "$OUT/$name.json"))"
done
