# Toolbelt: every link DIP gave, and whether it really works

Written by `node scripts/toolbelt/check.mjs`; don't edit by hand. "Works" means it was installed and passed a real test on a cloud machine.

Install one: `node scripts/toolbelt/check.mjs --install --only <id>`. Install all: `--install` (add `--heavy` for the big ones).

| Tool | Link | State | Note |
|---|---|---|---|
| uv | [docs.astral.sh/uv](https://docs.astral.sh/uv/) | ✅ Works, tested 2026-12-29 |  |
| reverse-api-engineer | [kalil0321/reverse-api-engineer](https://github.com/kalil0321/reverse-api-engineer) | ✅ Works, tested 2026-12-29 |  |
| claude-real-video | [HUANGCHIHHUNGLeo/claude-real-video](https://github.com/HUANGCHIHHUNGLeo/claude-real-video) | ✅ Works, tested 2026-12-29 |  |
| vera-video-check | [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | ✅ Works, tested 2026-12-30 | Machine check of talking videos (faster-whisper + mediapipe). Our own videos only: its pillow and protobuf versions have open security notes |
| frida | [frida/frida](https://github.com/frida/frida) | ✅ Works, tested 2026-12-29 |  |
| androguard | [androguard/androguard](https://github.com/androguard/androguard) | ✅ Works, tested 2026-12-29 |  |
| objection | [sensepost/objection](https://github.com/sensepost/objection) | ✅ Works, tested 2026-12-29 | starts here; real use needs an Android phone on USB |
| mitmproxy | [mitmproxy/mitmproxy](https://github.com/mitmproxy/mitmproxy) | ✅ Works, tested 2026-12-29 |  |
| radare2 | [radareorg/radare2](https://github.com/radareorg/radare2) | ✅ Works, tested 2026-12-29 |  |
| jadx | [skylot/jadx](https://github.com/skylot/jadx) | ✅ Works, tested 2026-12-29 |  |
| apktool | [iBotPeaches/Apktool](https://github.com/iBotPeaches/Apktool) | ✅ Works, tested 2026-12-29 |  |
| codebase-memory-mcp | [DeusData/codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp) | ✅ Works, tested 2026-12-29 |  |
| obscura | [h4ckf0r0day/obscura](https://github.com/h4ckf0r0day/obscura) | ✅ Works, tested 2026-12-29 |  |
| fetch-mcp | [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | ✅ Works, tested 2026-12-29 |  |
| playwright-mcp | [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | ✅ Works, tested 2026-12-29 |  |
| context7 | [upstash/context7](https://github.com/upstash/context7) | ✅ Works, tested 2026-12-29 |  |
| context-mode | [mksglu/context-mode](https://github.com/mksglu/context-mode) | ✅ Works, tested 2026-12-29 | needs Node 24: the script brings its own |
| skills-cli | [vercel-labs/skills](https://github.com/vercel-labs/skills) | ✅ Works, tested 2026-12-29 |  |
| codex | [openai/codex](https://github.com/openai/codex) | ✅ Works, tested 2026-12-29 | starts here; answering needs DIP's OpenAI login |
| cline | [cline/cline](https://github.com/cline/cline) | ✅ Works, tested 2026-12-29 | starts here; answering needs a model login |
| langgraph | [langchain-ai/langgraph](https://github.com/langchain-ai/langgraph) | ✅ Works, tested 2026-12-29 |  |
| openai-agents | [openai/openai-agents-python](https://github.com/openai/openai-agents-python) | ✅ Works, tested 2026-12-29 | loads here; running needs an OpenAI key |
| agent-shelf | [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents), [MiniMax-AI/MiniMax-H3](https://github.com/MiniMax-AI/MiniMax-H3), [teskor-hub/minimax-h3-skill](https://github.com/teskor-hub/minimax-h3-skill) | ✅ Works, tested 2026-12-29 | 283 specialist agents + 2 MiniMax H3 prompt skills, fetched one at a time (loading all would cost tokens in every chat). The other 8 MiniMax skills only run in MiniMax's own Hub |
| sculta | [wrong-nebula/sculta](https://github.com/wrong-nebula/sculta) | ✅ Works, tested 2026-12-29 | 3D models from a few lines of text, no graphics card. Guide: library.mjs get sculta |
| minimax-mcp | [MiniMax-AI/MiniMax-MCP](https://github.com/MiniMax-AI/MiniMax-MCP) | ✅ Works, tested 2026-12-29 | starts here; making anything needs DIP's own paid MiniMax key. Not needed: MiniMax H3 already works through Higgsfield |
| career-ops | [career-ops-hq/career-ops](https://github.com/career-ops-hq/career-ops), [Tqhuyen/phd-search-agent](https://github.com/Tqhuyen/phd-search-agent) | ✅ Works, tested 2026-12-29 |  |
| ghost-studio | [effe-exe/ghost-studio](https://github.com/effe-exe/ghost-studio) | ✅ Works, tested 2026-12-29 | film clips cost Higgsfield credits: DIP is asked first |
| skills-in-repo | [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills), [Jakeschincariol/youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill), [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills), [sickn33/agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills), [agentos.guide/free/1000-open-source-skills](https://agentos.guide/free/1000-open-source-skills/), [evabenn/cybersecurity-resources](https://github.com/evabenn/cybersecurity-resources), [doorlessai/explainer-video](https://github.com/doorlessai/explainer-video) | ✅ Works, tested 2026-12-29 |  |
| claude-plugins | [obra/superpowers](https://github.com/obra/superpowers), [anthropics/skills](https://github.com/anthropics/skills) | 📖 Nothing to install | Claude plugins: loaded by the app in every chat, not by this script |
| opportunity-lists | [lukasz-madon/awesome-remote-job](https://github.com/lukasz-madon/awesome-remote-job), [awesomedata/awesome-public-datasets](https://github.com/awesomedata/awesome-public-datasets), [paperswithbacktest/awesome-systematic-trading](https://github.com/paperswithbacktest/awesome-systematic-trading), [XiaomingX/ai-money-maker-handbook](https://github.com/XiaomingX/ai-money-maker-handbook), [sindresorhus/awesome](https://github.com/sindresorhus/awesome) | ✅ Works, tested 2026-12-29 | leads written by strangers: check each page; the money handbook is mostly Chinese |
| godot | [godotengine/godot](https://github.com/godotengine/godot) | ✅ Works, tested 2026-12-25 |  |
| rust | [rust-lang/rust](https://github.com/rust-lang/rust), [tokio-rs/tokio](https://github.com/tokio-rs/tokio), [serde-rs/serde](https://github.com/serde-rs/serde), [actix/actix-web](https://github.com/actix/actix-web) | ✅ Works, tested 2026-12-25 |  |
| n8n | [n8n-io/n8n](https://github.com/n8n-io/n8n) | ✅ Works, tested 2026-12-26 | 3 GB. Always-on automations need DIP's PC. Free for our own use, not for resale |
| ghidra | [NationalSecurityAgency/ghidra](https://github.com/NationalSecurityAgency/ghidra) | 🖥 DIP's PC or phone, not tested | Needs a screen; radare2 does the same job in the cloud |
| mobsf | [MobSF/Mobile-Security-Framework-MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF) | 🖥 DIP's PC or phone, not tested | Runs as a server in Docker; jadx, Apktool and androguard cover it in the cloud |
| zap | [zaproxy/zaproxy](https://github.com/zaproxy/zaproxy) | 🖥 DIP's PC or phone, not tested | Long-running scanner with a screen |
| blender-mcp | [ahujasid/blender-mcp](https://github.com/ahujasid/blender-mcp) | 🖥 DIP's PC or phone, not tested | Needs Blender open on a screen |
| openhands | [OpenHands/OpenHands](https://github.com/OpenHands/OpenHands) | 🖥 DIP's PC or phone, not tested | Needs Docker and a model login |
| free-claude-code | [Alishahryar1/free-claude-code](https://github.com/Alishahryar1/free-claude-code) | 🖥 DIP's PC or phone, not tested | Feeds agents on the PC; needs DIP's free model keys |
| locally-uncensored | [PurpleDoubleD/locally-uncensored](https://github.com/PurpleDoubleD/locally-uncensored) | 🖥 DIP's PC or phone, not tested | Desktop app, needs a graphics card |
| desktop-apps | [debpalash/voicestudio](https://github.com/debpalash/voicestudio), [OpenWhispr/openwhispr](https://github.com/OpenWhispr/openwhispr), [capsoftware/cap](https://github.com/capsoftware/cap) | 🖥 DIP's PC or phone, not tested | Desktop apps: microphone, screen |
| server-apps | [appflowy-io/appflowy](https://github.com/appflowy-io/appflowy), [opf/openproject](https://github.com/opf/openproject), [calcom/cal.diy](https://github.com/calcom/cal.diy), [chatwoot/chatwoot](https://github.com/chatwoot/chatwoot), [every-app/open-seo](https://github.com/every-app/open-seo) | 🖥 DIP's PC or phone, not tested | Each needs an always-on server and database |
| bevy-tauri | [bevyengine/bevy](https://github.com/bevyengine/bevy), [tauri-apps/tauri](https://github.com/tauri-apps/tauri) | 🖥 DIP's PC or phone, not tested | Libraries for a game or desktop app; added when we build one |
| opengym | [DuarteSantos8/openGym](https://github.com/DuarteSantos8/openGym) | 🖥 DIP's PC or phone, not tested | Phone app: install the APK on the phone |
| lists | [punkpeye/awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers), [aibuilderspace.substack.com](https://aibuilderspace.substack.com), [allenvert.com/rattle](https://allenvert.com/rattle/) | 📖 Nothing to install | Lists and articles, nothing to install |
| github-mcp-server | [github/github-mcp-server](https://github.com/github/github-mcp-server) | 📖 Nothing to install | Same job as the gh command, which every chat has |
| rust-agents | [liquidos-ai/AutoAgents](https://github.com/liquidos-ai/AutoAgents), [zavora-ai/adk-rust](https://github.com/zavora-ai/adk-rust) | 📖 Nothing to install | Rust libraries for building agents; no program to run |
| ai-goofish-monitor | [Usagi-org/ai-goofish-monitor](https://github.com/Usagi-org/ai-goofish-monitor) | 🚫 Left out | A bot for a Chinese second-hand market: needs a Chinese account and swaps accounts and proxies to avoid blocks |
| telegram-group | [AZeC4/TelegramGroup](https://github.com/AZeC4/TelegramGroup) | 🚫 Left out | Chinese list of Telegram groups with referral links and account sellers: scam risk |
| seo-skills | [seranking/seo-skills](https://github.com/seranking/seo-skills) | 🚫 Left out | Needs a paid SE Ranking account |
| old-agents | [microsoft/autogen](https://github.com/microsoft/autogen), [FoundationAgents/MetaGPT](https://github.com/FoundationAgents/MetaGPT), [SWE-agent/SWE-agent](https://github.com/SWE-agent/SWE-agent), [paul-gauthier/aider](https://github.com/paul-gauthier/aider) | 🚫 Left out | Stopped or replaced, according to our earlier check |
| open-higgsfield | [wide-trace/open-higgsfield](https://github.com/wide-trace/open-higgsfield) | 🚫 Left out | No licence, and it asks for your keys on a stranger's server |
| craft-anything | [storytold/craft-anything](https://github.com/storytold/craft-anything) | 🚫 Left out | Too early |
| not-found | [QwinkleTee/fastsh](https://github.com/QwinkleTee/fastsh), [gittrend.io](https://gittrend.io) | 🚫 Left out | Could not be found or checked |
| skool | [www.skool.com/ai-seo-with-julian-goldie-1553/](https://www.skool.com/ai-seo-with-julian-goldie-1553/classroom) | 🚫 Left out | Members only: export the lessons to Drive |
| minimax-comfyui-mcp | [elderlansouza/minimax-h3-comfyui-desktop-mcp](https://github.com/elderlansouza/minimax-h3-comfyui-desktop-mcp), [huggingface.co/MiniMaxAI/MiniMax-H3](https://huggingface.co/MiniMaxAI/MiniMax-H3) | 🖥 DIP's PC or phone, not tested | Needs ComfyUI and a big graphics card on DIP's PC |
| hermes-video | [agentos.guide/free/marquee-hermes-11-video](https://agentos.guide/free/marquee-hermes-11-video/), [Adolanium/hermes-office](https://github.com/Adolanium/hermes-office), [faze39/dioramic](https://github.com/faze39/dioramic), [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) | 🖥 DIP's PC or phone, not tested | Hermes plugins run in the Hermes app on the PC. The six recipes are in docs/VIDEO_PROMPT_RECIPES.md, usable here |
| minimax-h3-guide | [flyneai/awesome-minimax-h3-guide](https://github.com/flyneai/awesome-minimax-h3-guide), [topics/minimax-h3-prompts](https://github.com/topics/minimax-h3-prompts) | 📖 Nothing to install | Prompt lists to search in |
| mitosis | [mitosis.be-of-dao.com](https://mitosis.be-of-dao.com/) | 📖 Nothing to install | A web page, nothing to install: drop a song in, a 3D shape grows on every beat. Free version: hide the panels with M and screen-record |
| promptkura | [promptkura.me/library](https://promptkura.me/library) | 🚫 Left out | Needs a sign-in per chat. The legal chat has one that DIP approved (30 Dec 2026, reported by that chat): ask it to search a topic. Read and vet each item before adding it |
| mmx-cli | [MiniMax-AI/cli](https://github.com/MiniMax-AI/cli) | 🚫 Left out | Does the same as minimax-mcp and needs the same paid key |
