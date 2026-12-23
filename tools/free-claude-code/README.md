# Free Claude Code (FCC): free fallback models for DIP's PC swarm

Source: DIP's guide "Run Claude Code for Free" (@bk.ai) → https://github.com/Alishahryar1/free-claude-code
Vetted 16 Dec 2026 (session_017gMmfEYS8ZwasbREmFsZfm): popular open-source project, README badge **AGPL-3.0**
(one third-party page says MIT: check LICENSE before copying any code; we only RUN it, we never vendor it).

## What it is (and is not)
- A local **proxy**: the Claude Code app (and Codex, OpenCode, Cline, Aider…) talks to it, and it forwards every
  request to a free provider: **NVIDIA NIM** (default), **Groq**, **OpenRouter**.
- You do **not** get Anthropic's Claude models for free: the answers come from other models (e.g. Nemotron, Llama).
  Expect weaker coding on hard tasks; fine for chores, drafts, bulk edits, research.
- Free limits belong to each provider and change without notice.

## When the hive uses it
- DIP hits his Claude usage limit and wants the local swarm (Kilo_Bot / SWBF3 loop, research, bulk edits) to keep going.
- Never for: anything that needs the band's secrets, the live site deploy, or final review of code that ships
  (those stay on real Claude Code + the 23/23 gate).

## Safety rules (hive)
1. **Everything Claude Code reads goes to the provider** (NVIDIA / Groq / OpenRouter). Never run it in a folder with
   `.env`, keys, tokens, private fan data or unreleased masters. The SWBF3 folder and public repo code are fine.
2. Don't pipe the installer straight into the shell. Download, read, then run:
   ```powershell
   # Windows (PowerShell)
   iwr https://raw.githubusercontent.com/Alishahryar1/free-claude-code/main/scripts/install.ps1 -OutFile $env:TEMP\fcc-install.ps1
   notepad $env:TEMP\fcc-install.ps1      # read it first: it should only install uv/python + the agents you pick
   & $env:TEMP\fcc-install.ps1
   ```
   ```bash
   # macOS / Linux
   curl -fsSL https://raw.githubusercontent.com/Alishahryar1/free-claude-code/main/scripts/install.sh -o /tmp/fcc-install.sh
   less /tmp/fcc-install.sh && sh /tmp/fcc-install.sh
   ```
3. Provider keys go only into FCC's Admin UI (Providers → Add key). Never paste them in a chat or commit them.
4. Keep FCC's Admin UI on localhost (default); don't expose its port to the internet.

## Setup (about 10 minutes, on the PC)
1. Install (rule 2). Pick **Claude Code** when asked.
2. Start: Windows/Mac open the **Free Claude Code** app; Linux `fcc-server` (keep the terminal open). Admin UI opens.
3. Free keys: NVIDIA https://build.nvidia.com/settings/api-keys (default) · Groq https://console.groq.com/keys ·
   OpenRouter https://openrouter.ai/keys. Admin UI → Providers → Add key → Save.
4. Model: keep `nvidia_nim/nvidia/nemotron-3-ultra-550b-a55b` or pick another → Apply.
   **Model Config → Fallback Models:** NVIDIA → Groq (`groq/llama-3.3-70b-versatile`) → OpenRouter
   (`open_router/openrouter/free`), so a rate limit on one switches to the next.
5. In the project folder: `fcc-claude .` (others: `fcc-codex`, `fcc-opencode`, `fcc-cline`, `fcc-aider`).

## With the SWBF3 kit
`cd C:\path\to\SWBF3-PC` → `fcc-claude .` → paste `tools/swbf3-qa/PASTE_THIS_PROMPT.md` as usual. The snapshot /
rollback / evidence rules matter even more with weaker models: never accept a "PASS" without the pasted output.

## On DIP's phone (added 23 Dec 2026)
The `install.ps1` line is **for Windows only**. Android has no PowerShell of its own, and the installer needs Windows folders.

**Recommended: FCC runs on the PC, the phone sends it jobs through Telegram** (built into FCC)
1. PC: install FCC as above and start it.
2. Phone: in Telegram, message **@BotFather** → `/newbot`; message **@userinfobot** to get your numeric user ID.
3. PC: Admin UI → Messaging → platform **telegram** → bot token, **Allowed Telegram User ID** (only yours), and an
   **Allowed Directory** that has no keys or `.env` files → Apply.
4. Send the bot a job from the phone. The PC must stay on. Treat the bot token like a password.

`fcc-claude` and `fcc-codex` are commands typed **on the PC**, inside a project folder, after installing:
`fcc-claude .` opens Claude Code on the free models, `fcc-codex .` opens Codex. Neither needs a separate install line.

**Without a PC (experimental, not tested by us):** Termux from F-Droid → `pkg install proot-distro` →
`proot-distro install ubuntu` → `proot-distro login ubuntu`, then follow the Linux steps above. FCC does not list Android as
supported, it needs Python 3.14, and the phone may kill it in the background. For coding from the phone, the Claude app is simpler.

A pinned version: set `$env:FCC_INSTALL_VERSION = '<version>'` before running the installer. FCC releases very often.
