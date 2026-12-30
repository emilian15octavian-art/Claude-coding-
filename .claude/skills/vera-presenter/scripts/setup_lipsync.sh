#!/usr/bin/env bash
# Free lip-sync (LatentSync 1.5) and its judge (SyncNet) on a plain CPU: about 12 GB of disk, no key, no graphics card. usage: setup_lipsync.sh TARGET_DIR
set -euo pipefail
D=$1; M=$D/models; mkdir -p "$M"/{vae,pose,whisper,sync}
[ -x "$D/v/bin/python" ] || uv venv -q --python 3.12 "$D/v"
uv pip install -q --python "$D/v" torch==2.16.0 torchvision==0.29.2 diffusers==0.44.0 transformers==5.27.1 accelerate==1.16.0 librosa==0.11.0 onnxruntime==1.32.0 opencv-python-headless==5.1.0.95 numpy==2.4.6 soundfile==0.14.0 einops==0.8.2 python-speech-features==0.6 pyyaml
get() { # file, sha256, address (pinned commit). A download gets its real name only after the checksum is right.
  [ -s "$M/$1" ] && return 0
  curl -fsSL --retry 3 -o "$M/$1.part" "https://huggingface.co/$3"
  echo "$2  $M/$1.part" | sha256sum -c --quiet || { echo "wrong checksum, refused: $1"; exit 1; }
  mv "$M/$1.part" "$M/$1"
}
LS=ByteDance/LatentSync-1.5/resolve/32a20d29aead0498e3e885e90dbbe8027da1b61b
VAE=stabilityai/sd-vae-ft-mse/resolve/31f26fdeee1355a5c34592e401dd41e45d25a493
WH=openai/whisper-tiny/resolve/169d4a4341b33bc18d8881c4b69c2e104e1cc0af
get sync/latentsync_unet.pt 6440b49a7ccceff56cdc001f5f17605216337f5bbd66fa360139768926e23f51 $LS/latentsync_unet.pt &
BIG=$!
get sync/syncnet_v2.model 961e8696f888fce4f3f3a6c3d5b3267cf5b343100b238e79b2659bff2c605442 $LS/auxiliary/syncnet_v2.model
get vae/diffusion_pytorch_model.safetensors a1d993488569e928462932c8c38a0760b874d166399b14414135bd9c42df5815 $VAE/diffusion_pytorch_model.safetensors
get vae/config.json 92d3dfb746fca211a2c9e019e285f8597412211728dce3c5bcf4eda0f2d62e7e $VAE/config.json
get pose/dw-ll_ucoco_384.onnx 724f4ff2439ed61afb86fb8a1951ec39c6220682803b4a8bd4f598cd913b1843 yzd-v/DWPose/resolve/1a7144101628d69ee7a3768d1ee3a094070dc388/dw-ll_ucoco_384.onnx
get whisper/model.safetensors 7ebd0e69e78190ffe1438491fa05cc1f5c1aa3a4c4db3bc1723adbb551ea2395 $WH/model.safetensors
get whisper/config.json ffdccec4f3211f4c63310f2b7098f309fe70f3952cedc5e4d11e43f5b2379b98 $WH/config.json
get whisper/preprocessor_config.json 9b5cd03a36fbb8a627c64d98a5b5b126ead95a77720723944487311f0110b666 $WH/preprocessor_config.json
wait $BIG
code() { # name, address, commit
  [ -d "$D/$1/.git" ] || git clone -q "$2" "$D/$1"
  git -C "$D/$1" checkout -q "$3"
}
code LatentSync https://github.com/bytedance/LatentSync a229c3948406bc2cf6eaf4873e662e70c6a04746
code syncnet_python https://github.com/joonson/syncnet_python 907c0b579c2e2d83f0eae1b2ac9e720cde4e5623
# The judge's file is an old format that could hold code: open it once after its checksum, keep numbers only.
[ -s "$M/sync/syncnet_v2_safe.pt" ] || "$D/v/bin/python" -I - "$M/sync/syncnet_v2.model" "$M/sync/syncnet_v2_safe.pt" <<'PY'
import sys, torch
torch.save({k: v.clone() for k, v in torch.load(sys.argv[1], map_location="cpu", weights_only=False).items()}, sys.argv[2])
PY
