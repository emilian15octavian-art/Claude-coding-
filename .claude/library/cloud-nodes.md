# Free compute nodes (Gate 2: offload heavy work)

Ready now (no signup):
- **This cloud container:** Linux x86_64, ffmpeg, faster-whisper, librosa, OpenCV, Playwright Chromium. Run heavy jobs
  in the background (`run_in_background`). Gone when the session ends: keep results in the repo or Drive.
- **Cloudflare Workers + Workers AI (free tier):** the hive; light AI calls only (`worker/airouter.js`).

Needs the band to sign up (accounts and billing details are theirs; never created automatically):
| Node | Free tier | Good for | Setup the band does |
|---|---|---|---|
| Oracle Cloud Always Free | 4 ARM OCPUs, 24 GB RAM, 24/7 | Postiz, Ollama, Open Notebook, a 24/7 worker | cloud.oracle.com signup → create Ampere A1 VM → add SSH key; tell Claude the host |
| Google Colab | Free T4 GPU (session limits) | Batch Whisper, Wan2.1/LTX video, ACE-Step audio | colab.research.google.com with the band's Google account |
| Kaggle Notebooks | ~30 GPU h/week | Same as Colab, longer jobs | kaggle.com account + phone verification |
| Hugging Face ZeroGPU | Shared GPU Spaces | Demo apps for models | huggingface.co account |
| Google Cloud e2-micro | Always-free micro VM (1 GB egress/mo) | Tiny cron/webhook relay | needs a billing account; set a budget alert |
| AWS free tier | Time-limited t4g/t3 credits | Avoid unless needed | billing alarm at $1 first |

Not used: GitHub Actions (project rule `check:rules` forbids code-host CI; Cloudflare cron + Claude scheduled tasks
cover scheduling). Paid credits (Modal, Higgsfield) only with the band's approval and a budget.
