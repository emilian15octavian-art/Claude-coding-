# Token savers and video tools DIP sent (10 Dec 2026)

DIP sent microsoft/TokenEconomizer ("add this and similar, full list hunt find") and a creator's list of video tools
(Cinematic Skill, OpenMontage, Remotion, earshot, VideoLingo) plus BLA. Maker School is a paid course: skipped
(the site stays free). Every link was followed to its real GitHub repo (short links on go.nicksaraev.com, host
allowed for this) and cloned read-only into the scratchpad; nothing runs before its row is in SECURITY_AUDIT.md.

## Token savers (TOK)

Measured claims are the authors' own; we measure our own before/after with ccusage.

| Tool | Repo | What it saves | Licence | Decision |
|---|---|---|---|---|
| ccusage | ryoppippi/ccusage | measures cost per day/session from local logs (saves nothing itself) | MIT | adopt first: the before/after proof |
| TokenEconomizer | microsoft/TokenEconomizer | micro-skills from past sessions, tool pruning, failure-loop guard; 18-31 % lower cost on SWE-Bench | MIT | adopt after audit; tool pruning OFF in cloud sessions until measured (it could hide rarely used tools like AskUserQuestion) |
| rtk | rtk-ai/rtk | compresses shell output (tests, builds, git) | Apache-2.0 (proxy is BUSL, not used) | already approved and in use |
| graphify | (installed) | code graph queries instead of raw reads | | already in use (CLAUDE.md rule) |
| codebase-memory-mcp | DeusData/codebase-memory-mcp | code graph MCP, compact paged results | MIT | trial later, only if graphify falls short |
| Serena | oraios/serena | language-server symbol reads/edits | GPL-3.0 (local use only) | trial later on DIP's PC |
| Headroom | chopratejas/headroom | prompt/tool-output compression proxy | Apache-2.0 | later; beacon on by default (opt out) |
| LLMLingua | microsoft/LLMLingua | prompt compression with a small model (16 GB GPU ok) | MIT | DIP's PC for long-document jobs, not for coding sessions |
| caveman | JuliusBrussee/caveman | terse output | Apache-2.0 | skip: default telemetry, and terse replies would break the DIP canary |
| GitNexus | abhigyanpatwari/GitNexus | code graph | PolyForm Noncommercial | skip: not free for a band business |
| tokenmiser, claudectx | | rewrite CLAUDE.md | MIT | skip: would overwrite our hand-tuned rules |
| Repomix, code2prompt | | pack a repo for a web model | MIT | optional, never pack secrets |

## Video tools (VID)

| Tool | Repo | What it does | Licence | Decision |
|---|---|---|---|---|
| Remotion | remotion-dev/remotion | motion graphics in React | Remotion licence (free up to 3 people) | already in use (motlab, Hook Reel) |
| earshot | Leonxlnx/earshot | sound effects from words, 922 designs, CPU, MCP + plugin | MIT | adopt after audit: games SFX and reel sound design |
| Cinematic Skill | Moh4696/cinematic-skill | narrated documentaries drawn by code (Skia), public-domain photos | MIT | adopt after reading every file (agent instructions); band story / explainer films |
| VideoLingo | Huanshere/VideoLingo | subtitles, translation, dubbing | Apache-2.0 | DIP's PC (GPU): reels in our 14 languages; lyrics only from content-lyrics/ |
| OpenMontage | OpenMontageInc/OpenMontage | agentic video production, 12 pipelines | AGPL-3.0 | DIP's PC only, never inside the site code (AGPL); check which providers are free |
| BLA | qybaihe/bla | poisons compiled releases against AI reverse engineering | MIT | not now: the site is open web code, and obfuscating it would fight CSP, heal.js, accessibility and SEO |

## Steps
1. Audit rows (TokenEconomizer, earshot, Cinematic Skill) in SECURITY_AUDIT.md.
2. Install in this cloud session: ccusage (npx), TokenEconomizer plugin (micro-skills + loop guard, tool pruning off).
3. Skills: Cinematic Skill and earshot registered in `.claude/skills/tool-registry` with how to call them.
4. DIP's PC list (VideoLingo, OpenMontage, LLMLingua, Serena) goes into the VID plan for the PC stack.
5. Measure: ccusage before/after a week; keep only what pays.

## Done 10 Dec (cloud session)
- earshot installed from the pinned commit into `.claude/tools/.venv`; tested offline (`EARSHOT_OFFLINE=1`): a game coin chime (0.69 s, -14 LUFS) and a heavy whoosh, both clean, CPU only.
- Cinematic Skill copied into `.claude/skills/cinematic-film/` (MIT, pin bf43556, `SOURCE.md` + upstream licence). Its skia-python renderer needs its own audit row before the first render.
- Both registered in `.claude/skills/tool-registry`.
- TokenEconomizer NOT installed in the cloud: its learning store lives in `~/.tokeneconomizer`, which a cloud container loses, so it belongs on DIP's PC.
- ccusage moved to TOK-2: needs its own audit row first (read-only usage report).

## TokenEconomizer on DIP's PC (step by step)
1. `git clone https://github.com/microsoft/TokenEconomizer && cd TokenEconomizer && git checkout 7993da5` (the audited commit; never `latest`).
2. In Claude Code: `claude plugin marketplace add ./` from that folder, then install the plugin it lists.
3. Turn tool hiding off: `te config set toolprune off` (or set `TE_TOOLPRUNE=off`). At most `propose` later; any deny rule it suggests needs DIP's OK.
4. Loop guard: off (`TE_LOOPGUARD=off`) unless DIP accepts its small extra calls to a cheap model.
5. After a week, compare with ccusage; keep it only if the bill is lower.

## PC video stack (feeds VID)
VideoLingo (dub/subtitle reels into our 14 languages, uses the 16 GB GPU), OpenMontage (AGPL, PC only, never in the site code), LLMLingua (prompt compression), Serena (code by symbol). Each gets an audit row before install.
