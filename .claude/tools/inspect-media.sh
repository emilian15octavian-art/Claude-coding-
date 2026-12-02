#!/usr/bin/env bash
# inspect-media.sh <url_or_file> : "watch & hear" bundle in /tmp/claude-media-inspect/<slug>/
#   - metadata.json + transcript (captions, else local Whisper on the audio)
#   - contact.jpg: keyframe every 3 s + scene changes, as one grid image (read it with the Read tool)
#   - audio.json: BPM, onsets, drops, loudness curve (librosa)
# Rules (band, SECURITY_AUDIT.md): yt-dlp downloads ONLY the band's own uploads. For other creators' URLs this
# script stops at public metadata (title, description, length, chapters, caption list); no video/audio/caption
# download. Local files and the band's channel get the full bundle.
set -euo pipefail
IN="${1:?usage: inspect-media.sh <url_or_file>}"
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$(cd "$HERE/../.." && pwd)"
PY="$HERE/.venv/bin/python"
OWN_CHANNELS="${OWN_CHANNELS:-@bleedingdebts316}"   # extra handles/channel ids, space separated
BASE=/tmp/claude-media-inspect
need() { command -v "$1" >/dev/null 2>&1 || { echo "missing: $1 (install it; audited in SECURITY_AUDIT.md)" >&2; exit 3; }; }
need ffmpeg; need ffprobe
if [ ! -x "$PY" ]; then
  need uv; uv venv -q "$HERE/.venv" && uv pip install -q --python "$PY" librosa soundfile
fi
slug="$(printf '%s' "$IN" | sed 's#.*/##; s/[^A-Za-z0-9._-]/_/g' | cut -c1-60)"; OUT="$BASE/${slug:-media}"
mkdir -p "$OUT"; MEDIA=""

if [ -f "$IN" ]; then
  MEDIA="$IN"; ffprobe -v quiet -print_format json -show_format -show_streams "$IN" > "$OUT/metadata.json"
else
  need yt-dlp
  yt-dlp -J --skip-download --no-warnings "$IN" > "$OUT/raw.json" 2>"$OUT/yt.err" || { echo "metadata failed: $(tail -1 "$OUT/yt.err")"; exit 4; }
  "$PY" - "$OUT/raw.json" "$OUT/metadata.json" <<'EOF'
import json,sys
d=json.load(open(sys.argv[1]))
keep={k:d.get(k) for k in ("title","uploader","uploader_id","channel","channel_id","channel_url","duration","upload_date","view_count","like_count","webpage_url")}
keep["description"]=(d.get("description") or "")[:1500]
keep["chapters"]=[{"t":c.get("start_time"),"title":c.get("title")} for c in (d.get("chapters") or [])]
keep["captions_manual"]=sorted((d.get("subtitles") or {}).keys())[:20]
keep["captions_auto_count"]=len(d.get("automatic_captions") or {})
json.dump(keep,open(sys.argv[2],"w"),indent=1)
EOF
  rm -f "$OUT/raw.json"
  own=0; for c in $OWN_CHANNELS; do grep -q -- "$c" "$OUT/metadata.json" && own=1; done
  if [ "$own" != 1 ]; then
    echo "Not the band's own upload: metadata only (band rule). Bundle: $OUT"; cat "$OUT/metadata.json" | head -40; exit 0
  fi
  yt-dlp -q --no-warnings --write-subs --write-auto-subs --sub-langs "ro.*,en.*" --sub-format vtt \
    -f "bv*[height<=480]+ba/b[height<=480]/b" -o "$OUT/media.%(ext)s" "$IN" || true
  MEDIA="$(ls "$OUT"/media.* 2>/dev/null | grep -v '\.vtt$' | head -1 || true)"
fi
[ -n "$MEDIA" ] || { echo "no media downloaded; metadata in $OUT"; exit 5; }

# WATCH: frame every 3 s + scene changes -> contact sheet (6 columns, 240 px tiles)
mkdir -p "$OUT/frames"; rm -f "$OUT"/frames/*.jpg
if ffprobe -v error -select_streams v:0 -show_entries stream=codec_type -of csv=p=0 "$MEDIA" | grep -q video; then
  ffmpeg -v error -y -i "$MEDIA" -vf "select='isnan(prev_selected_t)+gte(t-prev_selected_t\,3)+gt(scene\,0.35)',scale=240:-2" \
    -vsync vfr -frames:v 60 "$OUT/frames/f_%03d.jpg"
  n=$(ls "$OUT"/frames/*.jpg | wc -l); rows=$(( (n + 5) / 6 ))
  ffmpeg -v error -y -pattern_type glob -i "$OUT/frames/*.jpg" -vf "tile=6x${rows}:padding=4:color=black" -frames:v 1 "$OUT/contact.jpg"
fi
# HEAR: mono 22 kHz wav -> librosa profile
ffmpeg -v error -y -i "$MEDIA" -vn -ac 1 -ar 22050 "$OUT/audio.wav"
"$PY" "$HERE/inspect_media.py" "$OUT/audio.wav" "$OUT/audio.json" >/dev/null
# TRANSCRIPT: captions if present, else faster-whisper (project .venv) if installed
VTT="$(ls "$OUT"/*.vtt 2>/dev/null | head -1 || true)"
if [ -n "$VTT" ]; then sed -E '/-->|^WEBVTT|^Kind:|^Language:|^$/d; s/<[^>]+>//g' "$VTT" | awk '!seen[$0]++' > "$OUT/transcript.txt"
elif [ -x "$ROOT/.venv/bin/python" ] && "$ROOT/.venv/bin/python" -c "import faster_whisper" 2>/dev/null; then
  ffmpeg -v error -y -i "$MEDIA" -vn -ac 1 -ar 16000 -c:a pcm_s16le "$OUT/audio16.wav"
  "$ROOT/.venv/bin/python" - "$OUT/audio16.wav" "$OUT/transcript.txt" <<'EOF'
import sys, wave
import numpy as np
from faster_whisper import WhisperModel
w = wave.open(sys.argv[1]); a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
segs,info=WhisperModel("small",compute_type="int8").transcribe(a,vad_filter=True)
with open(sys.argv[2],"w") as f:
    f.write(f"# language {info.language} ({info.language_probability:.2f})\n")
    for s in segs: f.write(f"[{s.start:6.1f}] {s.text.strip()}\n")
EOF
else echo "no captions and faster-whisper not installed: no transcript" > "$OUT/transcript.txt"; fi
echo "bundle: $OUT"; ls "$OUT"; cat "$OUT/audio.json"
