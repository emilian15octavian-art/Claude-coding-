# Every link DIP gave, and where it stands (24 Dec 2026)

What works in the cloud right now, with the date of its last real test: [docs/TOOLBELT.md](../docs/TOOLBELT.md). That page is the truth; the states below say where each tool belongs.
"In" = part of the brain or the site. "Cloud" = installed and tested by `node scripts/toolbelt/check.mjs --install`. "PC" = runs on your computer. "Read" = ideas only. "No" = not used, with the reason.
Details: [dev-stack](../tools/dev-stack/README.md) · `SECURITY_AUDIT.md` in the site project.

| Link | State | What for |
|---|---|---|
| [codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp) | In | Code memory for all agents. Beat graphify on the same question |
| [obscura](https://github.com/h4ckf0r0day/obscura) | In | Small browser that reads public pages |
| [explainer-video](https://github.com/doorlessai/explainer-video) | In | Our cartoon reels |
| [youtube-agent-skill](https://github.com/Jakeschincariol/youtube-agent-skill) | In | 11 YouTube skills |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | In | Finds new skills |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | In | 25 engineering skills, shared by every agent |
| [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) | In | Game skills |
| [superpowers](https://github.com/obra/superpowers) | In (Claude) | Work method. On the PC in Claude: type `/plugin` and search for superpowers |
| [anthropics/skills](https://github.com/anthropics/skills) | In (Claude) | Documents, design, skill making |
| [playwright-mcp](https://github.com/microsoft/playwright-mcp) | In | Browser control, added by `link` |
| [context7](https://github.com/upstash/context7) | In | Fresh documentation, added by `link` |
| [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | In | Fetch and file tools |
| [effe-exe/ghost-studio](https://github.com/effe-exe/ghost-studio) | In | Skills `ghost` (website design studio, 5,600 references) and `ghost-scroll` (scroll-driven film page) |
| [Motionsites-AI/cinematic-scroll](https://github.com/Motionsites-AI/cinematic-scroll) | In | Skill `cinematic-scroll-websites` (ten scroll-story designs with build prompts) |
| [claude-real-video](https://github.com/HUANGCHIHHUNGLeo/claude-real-video) | In | Studying videos |
| [free-claude-code](https://github.com/Alishahryar1/free-claude-code) | PC | Free models when the Claude limit is used up. [Guide](../tools/free-claude-code/README.md) |
| [context-mode](https://github.com/mksglu/context-mode) | Cloud + PC | Saves tokens. [Guide](../tools/context-mode/README.md) |
| [locally-uncensored](https://github.com/PurpleDoubleD/locally-uncensored) | PC | Local chat and images. [Guide](../tools/locally-uncensored/README.md) |
| [github-mcp-server](https://github.com/github/github-mcp-server) | PC | Not needed: `gh` and `find_github` do it |
| [reverse-api-engineer](https://github.com/kalil0321/reverse-api-engineer) | Cloud + PC | Own site only, never for social media posting |
| [agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills) | Shelf: `node scripts/skills/library.mjs find/get` | 2,766 skills, fetched one at a time |
| [uv](https://docs.astral.sh/uv/) | Cloud + PC | Python tools and scripts; `winget install --id=astral-sh.uv -e` |
| [career-ops](https://github.com/career-ops-hq/career-ops) | Cloud + PC | Jobs, CV, interviews, studies. Needs Node 22.19+; personal data stays in `~/career-ops-data` |
| [phd-search-agent](https://github.com/Tqhuyen/phd-search-agent) | Cloud (guides) | PhD guides (text); its Python tools not run yet |
| [blender-mcp](https://github.com/ahujasid/blender-mcp) | PC | 3D in Blender |
| [codex](https://github.com/openai/codex), [cline](https://github.com/cline/cline) | Cloud + PC | They start in the cloud; answering needs a login. `link` connects them |
| [OpenHands](https://github.com/OpenHands/OpenHands) ([old address](https://github.com/All-Hands-AI/OpenHands)) | Cloud | Coding agent; starts here, needs a model for real jobs |
| [voicestudio](https://github.com/debpalash/voicestudio), [openwhispr](https://github.com/OpenWhispr/openwhispr), [cap](https://github.com/capsoftware/cap) | PC | Voice, dictation, screen recording |
| [open-seo](https://github.com/every-app/open-seo), [seo-skills](https://github.com/seranking/seo-skills) | PC | SEO. The second needs a paid account |
| [appflowy](https://github.com/appflowy-io/appflowy), [openproject](https://github.com/opf/openproject), [cal.diy](https://github.com/calcom/cal.diy), [chatwoot](https://github.com/chatwoot/chatwoot) | PC | Need a server of their own; no job for them yet |
| [godot](https://github.com/godotengine/godot) | Cloud + PC | Games you can download |
| [bevy](https://github.com/bevyengine/bevy), [tauri](https://github.com/tauri-apps/tauri) | PC | A game or app you can download |
| [ghidra](https://github.com/NationalSecurityAgency/ghidra) | PC | SWBF3 work |
| [radare2](https://github.com/radareorg/radare2), [frida](https://github.com/frida/frida) | Cloud + PC | SWBF3 work |
| [MobSF](https://github.com/MobSF/Mobile-Security-Framework-MobSF), [ZAP](https://github.com/zaproxy/zaproxy) | PC | Security tests of our own things only |
| [Apktool](https://github.com/iBotPeaches/Apktool), [jadx](https://github.com/skylot/jadx), [androguard](https://github.com/androguard/androguard), [objection](https://github.com/sensepost/objection), [mitmproxy](https://github.com/mitmproxy/mitmproxy) | Cloud + PC | Security tests of our own things only |
| [cybersecurity-resources](https://github.com/evabenn/cybersecurity-resources) | In | Holy Ghost's reading list |
| [awesome-mcp-servers](https://github.com/punkpeye/awesome-mcp-servers) | Read | A list to search in |
| [langgraph](https://github.com/langchain-ai/langgraph), [openai-agents-python](https://github.com/openai/openai-agents-python), [AutoAgents](https://github.com/liquidos-ai/AutoAgents), [adk-rust](https://github.com/zavora-ai/adk-rust) | Read | For programming a new agent. The hive already does this job |
| [rust](https://github.com/rust-lang/rust), [tokio](https://github.com/tokio-rs/tokio), [serde](https://github.com/serde-rs/serde), [actix-web](https://github.com/actix/actix-web) | Cloud | Building blocks. We have 3 Rust skills |
| [aibuilderspace](https://aibuilderspace.substack.com) | In | The good repos from its posts are in the site |
| [Rattle](https://allenvert.com/rattle/) | Read | Unfinished research |
| [autogen](https://github.com/microsoft/autogen), [MetaGPT](https://github.com/FoundationAgents/MetaGPT), [SWE-agent](https://github.com/SWE-agent/SWE-agent), [aider](https://github.com/paul-gauthier/aider) | No | Stopped, replaced or no longer updated |
| [open-higgsfield](https://github.com/wide-trace/open-higgsfield) | No | No licence, and it asks for your keys on a stranger's server |
| [craft-anything](https://github.com/storytold/craft-anything) | No | Too early; watching it |
| [fastsh](https://github.com/QwinkleTee/fastsh), [gittrend.io](https://gittrend.io) | No | Could not be found or checked |
| Skool classroom | No | Members only: export the lessons to Drive and I will read them |
| [openGym](https://github.com/DuarteSantos8/openGym) | Phone | DIP's own gym tracker (24 Dec): free, no account, no ads, AGPL-3.0, active, about 27,600 stars. Take the signed APK from its GitHub releases, "Standard" size. Not part of the site; never copy its code there |
| [awesome-remote-job](https://github.com/lukasz-madon/awesome-remote-job), [awesome-public-datasets](https://github.com/awesomedata/awesome-public-datasets), [awesome-systematic-trading](https://github.com/paperswithbacktest/awesome-systematic-trading), [ai-money-maker-handbook](https://github.com/XiaomingX/ai-money-maker-handbook), [awesome](https://github.com/sindresorhus/awesome) | Cloud | Searched together: `node scripts/lists/find.mjs <words>` |
| [n8n](https://github.com/n8n-io/n8n) | Cloud, on request | Automations by drag and drop. For always-on use, run it on the PC |
| [ai-goofish-monitor](https://github.com/Usagi-org/ai-goofish-monitor) | No | Chinese market bot that swaps accounts to avoid blocks |
| [TelegramGroup](https://github.com/AZeC4/TelegramGroup) | No | Referral links and account sellers: scam risk |
| [agency-agents](https://github.com/msitarzewski/agency-agents), [MiniMax-H3](https://github.com/MiniMax-AI/MiniMax-H3), [minimax-h3-skill](https://github.com/teskor-hub/minimax-h3-skill) | Cloud + PC | 283 specialist agents and 2 video prompt skills: `node scripts/agents/library.mjs find <words>`, then `get <id>` |
| [MiniMax-MCP](https://github.com/MiniMax-AI/MiniMax-MCP), [mmx-cli](https://github.com/MiniMax-AI/cli) | Cloud, key needed | Not needed now: MiniMax H3 already works through Higgsfield |
| [minimax-h3-comfyui-desktop-mcp](https://github.com/elderlansouza/minimax-h3-comfyui-desktop-mcp), [H3 weights](https://huggingface.co/MiniMaxAI/MiniMax-H3) | PC | Needs ComfyUI and a big graphics card |
| [awesome-minimax-h3-guide](https://github.com/flyneai/awesome-minimax-h3-guide), [H3 prompt topic](https://github.com/topics/minimax-h3-prompts) | Read | Prompt lists |
| [Hermes video guide](https://agentos.guide/free/marquee-hermes-11-video/), [hermes-office](https://github.com/Adolanium/hermes-office), [dioramic](https://github.com/faze39/dioramic) | PC | Recipes rewritten in `docs/VIDEO_PROMPT_RECIPES.md` |
| [Mitosis](https://mitosis.be-of-dao.com/) | Web | Song visualiser in the browser, free version |
| [promptkura](https://promptkura.me/library) | No | Needs DIP's sign-in: export the prompts to Drive |
| [Sculta (was Forma)](https://github.com/wrong-nebula/sculta) | Cloud + PC | 3D models from a few lines of text, no Blender or graphics card. `node scripts/agents/library.mjs get sculta` |
| [LatentSync](https://github.com/bytedance/LatentSync) | Cloud, on request | Free lip-sync for Vera that redraws mouth and chin, no graphics card: about 2.5 minutes of work per second of video |
| [Chatterbox](https://github.com/resemble-ai/chatterbox) | Cloud, on request | Free copy of Vera's own chosen voice for any new script; MIT, no key |
| [SyncNet](https://github.com/joonson/syncnet_python) | Cloud, on request | Scores whether lips match the voice; installed with LatentSync |
| [MuseTalk](https://github.com/TMElyralab/MuseTalk) | Replaced | Tested on Vera and lost to LatentSync: the chin kept the old words |
| [llama.cpp](https://github.com/ggml-org/llama.cpp) | Cloud, on request | A small AI model that runs here for free, without internet. Too weak for writing; try it on sorting and tagging |
| [crewAI](https://github.com/crewAIInc/crewAI) | Cloud | Agent teams in Python; real answers need a model |
| [llama_index](https://github.com/run-llama/llama_index) | Cloud | Search in your own documents; real answers need a model |
| [mini-swe-agent](https://github.com/SWE-agent/mini-swe-agent) | Cloud | Small coding agent; needs a model. Successor of SWE-agent |
| [mem0](https://github.com/mem0ai/mem0) | Cloud | Memory for agents. Our own memory stays in Git; this one is for the PC swarm |
| [Orkas-VideoStudio](https://github.com/Orkas-AI/Orkas-VideoStudio) | Cloud | Free video workshop for agents. Check it first with: ovs doctor |
| [comfyui-mcp](https://github.com/artokun/comfyui-mcp) | Cloud | Starts here; making pictures needs ComfyUI on a PC with a graphics card |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI), [StabilityMatrix](https://github.com/LykosAI/StabilityMatrix), [ComfyUI_IPAdapter_plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus), [ComfyUI_examples](https://github.com/comfyanonymous/ComfyUI_examples), [comfyui_controlnet_aux](https://github.com/Fannovel16/comfyui_controlnet_aux), [ComfyUI-Impact-Pack](https://github.com/ltdrdata/ComfyUI-Impact-Pack), [ComfyUI-Manager](https://github.com/Comfy-Org/ComfyUI-Manager), [ComfyUI-Workflows-ZHO](https://github.com/ZHO-ZHO-ZHO/ComfyUI-Workflows-ZHO), [ComfyUI-WanVideoWrapper](https://github.com/kijai/ComfyUI-WanVideoWrapper), [ComfyUI-LTXVideo](https://github.com/Lightricks/ComfyUI-LTXVideo), [ComfyUI-Roundabout](https://github.com/0c0/ComfyUI-Roundabout), [Pixelle-Video](https://github.com/ATH-MaaS/Pixelle-Video), [258-Canvas](https://github.com/ken571571/258-Canvas), [h3lite](https://github.com/Rimagination/h3lite), [local-image-generation](https://github.com/bravegentleman/local-image-generation), [flux3-imagegen](https://github.com/nazariipolishchuk/flux3-imagegen) | PC | Free picture and video making; needs a graphics card. Start with StabilityMatrix, it sets up ComfyUI. Licences of ComfyUI_examples, LTXVideo and 258-Canvas are unclear: never copy them into our code |
| [agent-audio](https://github.com/AIEGOBOT/agent-audio) | PC | Free sound effects and beds. 25 GB of disk, 32 GB of memory, and DIP must accept the Stability licence of its models |
| [ollama](https://github.com/ollama/ollama), [vllm](https://github.com/vllm-project/vllm), [sglang](https://github.com/sgl-project/sglang), [letta](https://github.com/letta-ai/letta), [deer-flow](https://github.com/bytedance/deer-flow) | PC | Always-on servers. Ollama is the one for the local swarm; vLLM and sglang need a big graphics card; Letta and DeerFlow need a server and a model |
| [Open-Higgsfield](https://github.com/synvia-corp/Open-Higgsfield), [open-higgsfield](https://github.com/TechBeme/open-higgsfield), [OpenHiggsfield](https://github.com/imagine-art/OpenHiggsfield), [freefield](https://github.com/neuregex/freefield), [openjutsu](https://github.com/D3voz/openjutsu) | PC | Free versions of the Higgsfield screen. The program is free; the models behind it need a graphics card or a paid key |
| [Story-Film-Skills](https://github.com/badgids/Story-Film-Skills), [AI-Creative-Production-Toolkit](https://github.com/voyager67/AI-Creative-Production-Toolkit) | Cloud | 497 film and picture skills on the shelf: node scripts/agents/library.mjs find <words> |
| [SWE-bench](https://github.com/SWE-bench/SWE-bench), [agentops](https://github.com/AgentOps-AI/agentops) | Read | SWE-bench is an exam for coding models. AgentOps needs an account and sends our data out; our own usage.mjs already counts |
| [nano-banana-ext-reverse-api-de](https://github.com/apimartl/nano-banana-ext-reverse-api-de), [Nano-Banana](https://github.com/ogtejash/Nano-Banana), [local-comfyui-image-gen](https://github.com/Vopcin2/local-comfyui-image-gen), [higgsfield-reverse-engineering](https://github.com/nighthawks0/higgsfield-reverse-engineering) | No | The first sells paid access through a middleman; the others have no licence, so we may not use the code |
| [flow-py](https://github.com/twofxz/flow-py), [flow-google-mcp](https://github.com/umerwaqas92/flow-google-mcp), [flowbridge](https://github.com/keethesh/flowbridge), [gemini-images-mcp](https://github.com/wandering-pork/gemini-images-mcp), [google-creative-cli](https://github.com/munirad7s/google-creative-cli) | No | They drive Google through DIP's own login, against Google's terms: his account (Drive, mail, YouTube) could be closed |
| [aider](https://github.com/Aider-AI/aider) | Cloud | Edits code from the terminal; needs a model, a free local one works |
| [FLUX.1-schnell](https://huggingface.co/black-forest-labs/FLUX.1-schnell), [SDXL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0), [RealVisXL](https://huggingface.co/SG161222/RealVisXL_V5.0) | PC | Free picture models for ComfyUI; need a graphics card |
| [FLUX.1-dev](https://huggingface.co/black-forest-labs/FLUX.1-dev) | No | Licence forbids business use |
| [pro-ext](https://github.com/apimartwz/nano-banana-pro-ext-reverse-api-de), [2-ext](https://github.com/apimartvla5y0/nano-banana-2-ext-reverse-api-de), [2-lite-ext](https://github.com/apimarto5ma0x/nano-banana-2-lite-ext-reverse-api-de), [nano-banana](https://github.com/apimartwp/nano-banana-reverse-api-de) | No | Same paid middleman as the other nano-banana repos |
