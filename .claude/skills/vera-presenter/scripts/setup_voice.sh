#!/usr/bin/env bash
# Vera's own voice, free, on a plain CPU: Chatterbox (MIT) copies her chosen sample. Needs setup_lipsync.sh first (shares its big packages). 3 GB more.
# usage: setup_voice.sh TARGET_DIR LATENTSYNC_DIR
set -euo pipefail
D=$1; L=$2; mkdir -p "$D/m"
SP=$(ls -d "$L"/v/lib/python3*/site-packages)
if [ ! -x "$D/v/bin/python" ]; then
  uv venv -q --python "$L/v/bin/python" "$D/v"
  echo "$SP" > "$(ls -d "$D"/v/lib/python3*/site-packages)/zz_shared.pth"
fi
uv pip install -q --python "$D/v" --no-deps chatterbox-tts==0.1.7 conformer==0.3.2 s3tokenizer==0.3.0 resemble-perth==1.0.1 diffusers==0.29.0 torchaudio==2.11.0
uv pip install -q --python "$D/v" transformers==5.2.0 omegaconf==2.4.0 onnx==1.24.0 "setuptools<81" pyloudnorm==0.2.0 sherpa-onnx==2.0.4 numpy==2.4.6
H=https://huggingface.co/ResembleAI/chatterbox/resolve/5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18
while read -r sum f; do
  [ -s "$D/m/$f" ] && continue
  curl -fsSL --retry 3 -o "$D/m/$f.part" "$H/$f"
  echo "$sum  $D/m/$f.part" | sha256sum -c --quiet || { echo "wrong checksum, refused: $f"; exit 1; }
  mv "$D/m/$f.part" "$D/m/$f"
done <<'F'
6552d70568833628ba019c6b03459e77fe71ca197d5c560cef9411bee9d87f4e conds.pt
2b78103c654207393955e4900aac14a12de8ef25f4b09424f1ef91941f161d4e s3gen.safetensors
914cb1696f47527fe8852ca8f1fe1fa63cb34f76f9c715e84e067b744dd0da81 t3_cfg.safetensors
d71e3a44eabb1784df9a68e9f95b251ecbf1a7af6a9f50835856b2ca9d8c14a5 tokenizer.json
f0921cab452fa278bc25cd23ffd59d36f816d7dc5181dd1bef9751a7fb61f63c ve.safetensors
F
echo "voice ready: $D"
