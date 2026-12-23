# Dev stack catalogue (DIP's links, 19-22 Dec 2026)

Checked 23 Dec 2026 by session_017gMmfEYS8ZwasbREmFsZfm: every repo below exists; licence and last-commit date were read from
the repo itself. "Reference" means nothing is installed: read it, or install it when a task needs it.
Not every repo's source was audited. Before the first real install of a "PC" or "Reference" item, run holy-ghost on that version.
House rules: pin a version at least 2 weeks old, never pipe a download into a shell, no secrets in chat.

## Installed in the hive (skills, usable now)
| Skill | From | Use |
|---|---|---|
| `web-game-playtest` | gamedev-skills/awesome-gamedev-agent-skills @2edd54a, Apache-2.0 | Plays a browser game with real taps/keys and saves screenshots. Tried on Debt Blocks: 11/11 steps ran |
| `game-feel` | same | Shake, hit-stop, squash and stretch for our games |
| `create-game-assets` | same | Consistent sprites with licence records |
| `find-skills` | vercel-labs/skills @cf40f6e, MIT | Searches the skills.sh library. CLI pinned to 1.10.1, telemetry off, find only |

Playtest note: serve `dist` with something that also answers `/api/games`, otherwise the leaderboard 404 marks the run as failed.
Not taken from that repo: 80 Godot, Unity, Unreal, Roblox, genre and other skills. Our games are plain canvas JavaScript.

## Already in the hive
| Repo | Where |
|---|---|
| obra/superpowers (MIT) | the `superpowers:*` plugin skills |
| anthropics/skills (licence per skill, no root licence) | frontend-design, skill-creator, docx, pdf, pptx, xlsx and more are already available |
| modelcontextprotocol/servers | `fetch` and `filesystem-assets` in `.mcp.json`. Its README says these are reference servers, not production-ready |
| microsoft/playwright-mcp (Apache-2.0) | `playwright` in `.mcp.json` |
| punkpeye/awesome-mcp-servers (MIT) | a list; the skill hunter's kind of source. Each server needs its own check |

## PC only: install when wanted
| Repo | Licence | Command or note |
|---|---|---|
| kalil0321/reverse-api-engineer | MIT | `uv tool install reverse-api-engineer==0.17.0`. Rules below |
| upstash/context7 | MIT | `claude mcp add context7 -- npx -y @upstash/context7-mcp@4.9.8` (current library docs; queries go to Upstash) |
| github/github-mcp-server | MIT | Not needed in the cloud (`gh` does it). On the PC use a token limited to one repo |
| ahujasid/blender-mcp | GPL-3.0 | Now named `mcp-for-blender`. Runs any Python inside Blender: save first. Set `DISABLE_TELEMETRY=true` (a basic usage record is on by default) |
| openai/codex, cline/cline | Apache-2.0 | Other coding agents; both also work through FCC |
| OpenHands/OpenHands | MIT | Autonomous coding agent; run it in its container, never on a folder with keys |
| erkamyaman/rust-anything | MIT | Its `worth-it` check says whether a port to Rust pays off, but needs 6.3.0 (18 Dec 2026): wait until about 1 Jan 2027 for our 2-week rule. Nothing in our stack needs it today |
| bevyengine/bevy, godotengine/godot | MIT or Apache-2.0 / MIT | Game engines, for a new downloadable game |
| tauri-apps/tauri | Apache-2.0 or MIT | Turns a web app into a small desktop/phone app |

## Reference: building agents
| Repo | Licence | State |
|---|---|---|
| langchain-ai/langgraph | MIT | Active |
| openai/openai-agents-python | MIT | Active |
| zavora-ai/adk-rust | Apache-2.0 | Active, Rust |
| liquidos-ai/AutoAgents | MIT or Apache-2.0 | Active, Rust |
| microsoft/autogen | MIT (code) | ⛔ **Archived**: Microsoft says use microsoft/agent-framework |
| SWE-agent/SWE-agent | MIT | ⚠️ Superseded by SWE-agent/mini-swe-agent |
| FoundationAgents/MetaGPT | MIT | ⚠️ Last commit January 2026 |
| paul-gauthier/aider | Apache-2.0 | ⚠️ Last commit May 2026 |

The hive already has its own planner/skeptic/builder/holy-ghost council, so none of these replaces anything.

## Reference: Rust libraries
rust-lang/rust, tokio-rs/tokio, serde-rs/serde, actix/actix-web: building blocks for a Rust program. They do nothing until one exists.

**Rattle** (https://allenvert.com/rattle/ → anthropics/rattle): a Rust-like language where a checker proves code keeps its
stated promises. The article says it is an unmaintained research preview, not security-audited and not for production. Lesson worth
keeping: a check is only as good as the promise it checks, so review the test's claim as hard as the code.

## Security and reverse-engineering tools (PC, Holy Ghost's shelf)
| Tool | Licence | Good for |
|---|---|---|
| NationalSecurityAgency/ghidra | Apache-2.0 | Reading a Windows `.exe` as code: the best fit for the SWBF3 work |
| radareorg/radare2 | LGPL-3.0 (mostly) | Same job, command line |
| frida/frida | wxWindows | Watching a running program's calls (SWBF3 file opens, audio) |
| skylot/jadx, iBotPeaches/Apktool, androguard/androguard | Apache-2.0 | Reading Android apps |
| MobSF/Mobile-Security-Framework-MobSF | GPL-3.0 | Automatic Android/iOS app report |
| sensepost/objection | GPL-3.0 | Phone app testing on top of Frida |
| mitmproxy/mitmproxy | MIT-style | Seeing your own device's web traffic |
| zaproxy/zaproxy | Apache-2.0 | Scanning **our own** site: passive scan only on live, active scan only on a local copy |

**Limits:** only our own site, apps and accounts, programs DIP may modify, or CTF/training targets. Not for other people's
sites or accounts, stealing logins, or removing paid protection. GPL/LGPL tools: run them, never copy their code into the site.

## reverse-api-engineer rules
- It records a site's private web requests and writes a client for them. Its default mode uses **your real Chrome with your
  logins**, and what it records goes to the AI model. Use `auto` mode (fresh browser) unless a login is really needed.
- Use it on our own site, or on services whose terms allow it.
- **Never for TikTok, Instagram, YouTube or Facebook posting.** Private-API posting breaks their terms and can get the band's
  accounts banned. The official developer apps (HC-0) stay the only route.
- Read the generated client before running it.
