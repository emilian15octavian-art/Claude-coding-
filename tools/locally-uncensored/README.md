# Locally Uncensored: free local AI studio on DIP's PC (chat, images, video, coding agent)

Source: https://github.com/PurpleDoubleD/locally-uncensored (DIP link, 17 Dec 2026). Vetted by session_017gMmfEYS8ZwasbREmFsZfm.

## What it is
Desktop app (Tauri; Windows installer, Linux AppImage/.deb/.rpm on the GitHub Releases page) that runs everything on
the PC: chat through Ollama, image and video generation through local diffusion workflows, plus a coding agent.
No cloud, no credits: the limit is the PC's GPU (DIP's 16 GB card fits SDXL/Flux-class images and short video clips).

## Vetting notes
- Solo developer (PurpleDoubleD), launched Dec 2026: young project → install the **signed release from GitHub
  Releases only**, never a re-upload; read its setup script before running it (it installs Node.js + Ollama + a model).
- Licence: the repo badge says **AGPL-3.0**, some write-ups say MIT. We only RUN it, never copy its code into the site,
  so either is fine. Check LICENSE before reusing any code.
- "Uncensored" = models without the usual content filters. **The band's rules still apply to every output**:
  no deception, no real people's faces/voices without consent, nothing sexual/violent beyond the music's themes,
  faith answers doubt without mocking it, and **label AI content** on every post (posting rule).
- Runs only on the PC (needs a GPU). Not for the cloud sessions.

## Use in the hive
- Free stills and short clips for reels/story videos (VID-STORY, templates) instead of paid Higgsfield credits;
  output goes into the admin 🖼 Hive gallery like any photo/video (then the viral check, then DIP approves).
- Local chat model as an offline helper for drafts (never for facts: facts must be true and checked).

## Install (PC)
1. GitHub Releases → download the Windows installer (or AppImage on Linux) → check the publisher/size on the page.
2. First run: let it install Ollama + one model; pick an image model that fits 16 GB VRAM.
3. Keep it local: don't expose its ports to the internet.
