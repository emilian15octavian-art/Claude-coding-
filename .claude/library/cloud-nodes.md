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

## Free schedulers and webhook relays that are NOT code-host CI (band, 4 Dec: "find places where you can do")
Options for the mesh and for heavy or long jobs, besides GitLab and Codeberg. Free tiers change, so re-check
each one before use. Accounts belong to the band.
| Place | Free use (check before use) | Best job here | What the band does |
|---|---|---|---|
| Cloudflare Worker cron (live) | Cron triggers on the free plan | The hive, drift watch, webhook receiver (HG-5) | nothing (in use) |
| Cloudflare Queues / Workflows | Durable multi-step jobs with retries | Per-account delivery retries (D2/D6), long post packs | check the free-plan limits in the dashboard; no new keys |
| Claude scheduled tasks (this platform) | Already available to this session | TT-7 daily overhaul, release-gate runs, desk checks | nothing; each run costs the band's Claude usage |
| Band's own PC (claude-auto, Ollama, ffmpeg) | Free, unlimited, local GPU/CPU | Stem splitting (StemForge patterns), long renders, Whisper batches | keep the PC on; Remote Control folder |
| Google Apps Script time triggers | Free with the band's Google account | Drive and Sheets chores (reel folders, survey sheets) | script.google.com, authorise once |
| Deno Deploy cron / Val Town cron | Free hobby tiers | Backup webhook relay if Cloudflare is down | sign up; the relay only forwards signed calls |
| Hugging Face Spaces (CPU) | Free, sleeps when idle | Small model demos, on-demand stem or tempo analysis | huggingface.co account |
| Supabase (pg_cron) | Free project, pauses after inactivity | Not needed while D1/KV cover storage | skip unless D1 limits are hit |
Rules: no code-host CI files (`check:rules`), no paid plans without approval, secrets only in each platform's own
secret store, and every relay verifies signatures (HG-5 pattern) before it acts.
