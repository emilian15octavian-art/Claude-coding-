# Shared shelf: what DIP gave us, for every chat and agent

DIP, 30 Dec 2026: what goes into one chat belongs to all. Read the line, open it if it helps your task, use it.
**Got something from DIP?** Same turn: read it, use it, then `node scripts/memory/inbox.mjs add "<what>" "<where>" "<good for>" "<who>"`, commit, push. Every chat hears of new lines by itself; the script costs no tokens when nothing is new.
This file is public. Private things (CV, legal, money, health, reports, mail) are only named here; the details are in DIP's private Doc "PRIVATE - What DIP gave us (shared shelf)" in Drive.

Format: `- date | what | where | good for | who`

<!-- newest first -->
- 2027-01-02 | ToysRust: 42 small Windows helpers in one light program | https://github.com/iagoesteevezz/toysRust | DIP's Windows 11 PC only; not installed yet, wait until 10 Jan 2027 | supervisor
- 2027-01-01 | Microsoft LLMLingua (text shortener) | https://github.com/microsoft/LLMLingua | halves long reading material for other models: scripts/economy/shorten.py; never for rules, lyrics, contracts | supervisor
- 2027-01-01 | Microsoft token saver (HarnessMinusMinus) | https://github.com/microsoft/HarnessMinusMinus | fewer steps per task; its idea is rule 1 in the token-economy skill; plugs into Codex, DeepSeek, pi, not Claude Code | supervisor
- 2027-01-01 | Fireshare: own video library, one link per video, original quality | scripts/fireshare/README.md | watching our own full-quality videos on DIP's PC; not for sending to others | video, marketing chats
- 2027-01-01 | AI Trading Desk catalogue + practice desk app | scripts/finance/practice-desk/ · find.mjs --in desk | learning about trading with pretend money; never real orders | supervisor
- 2027-01-01 | Skill speak-and-connect (learned from a book DIP gave; our own words only, never the book itself) | .claude/skills/speak-and-connect | DIP on camera, interviews, talks, replying to people, checking a take | all chats
- 2027-01-01 | The Algorithm skill: question, delete, simplify, accelerate, automate last | https://github.com/JensHeitmann/the-algorithm | every chat, before building or automating; our map in automation-map/ | supervisor
- 2027-01-01 | Software engineering study plan (coding-interview-university) | node scripts/career/study.mjs topics | coding tests and engineering jobs; pick topics, don't load it all | career
- 2027-01-01 | SkillSpector (NVIDIA skill scanner), Agent Reach (GitHub + YouTube search), Ponytail (two coding skills); Lemo-Opuscar and FreeLLMAPI run in the supervisor chat only, not listed yet | docs/TOOLBELT.md; skills ponytail, ponytail-review | scan outside skills before installing; find repos and videos; write less code | supervisor
- 2027-01-01 | Rule: use everything-claude-code for all tasks | .claude/skills/ecc-first/SKILL.md | Every real task: pick one or two ids from the table, our rules win | all chats
- 2027-01-01 | everything-claude-code (ECC), 395 skills and agents | https://github.com/affaan-m/everything-claude-code | coding, review, security, article writing, brand voice: node scripts/agents/library.mjs find <words>, ids start with ecc- | all chats
- 2027-01-01 | Substack drafts tool (unofficial, locked to reading and drafts) | scripts/substack/safe.mjs | Put story posts in DIP's Substack as drafts: node scripts/substack/safe.mjs call create_draft; DIP publishes. Waiting for DIP's address and login | all chats
- 2026-12-31 | Tools to compress, zip, split and send files (7-Zip, zstd, pack.py) | .claude/skills/big-files (section Make it small enough to send) | zip, 7z, split parts, songs under a size limit | all chats
- 2026-12-31 | public-apis: 2,699 free/public APIs on a searchable shelf | node scripts/apis/library.mjs find <words> --nokey (https://github.com/public-apis/public-apis) | outside data for site, radio research, content | all chats
- 2026-12-31 | Radio Screening Quiz (Jotform from an Instagram post) | https://form.jotform.com/263047369307158 | Nothing to use: paid radio pitching, no company named, no plays promised. Not filled in. Pitch stations ourselves for free (press-radio-agent) | supervisor
- 2026-12-31 | DIP on-camera scripts: series concept, 5 formats, 13 full scripts, no dates | docs/plans/on-camera-scripts-january-2027.html | every band post, reel and caption in January | all chats
- 2026-12-31 | Marketing plan January 2027 (draft) | docs/plans/marketing-january-2027.md | 4 weeks, 3 post ideas and 5 places outside Romania a week, one number to watch; waits for DIP's yes | marketing chat, post-scheduler, viral-content-architect
- 2026-12-31 | Business model and product plans 2027 | GitLab docs/plans/model-2027.md, nobody-knows-2027.md (private, proposals) | offers, products, scripts | marketing, selling-machine
- 2026-12-31 | Vera's right voice (Chatterbox) | skill vera-presenter, scripts/say.py and pace.py | every Vera voice line | all Vera work
- 2026-12-31 | diffusr connector | MCP diffusr, 2 free 15 s template ads; dry run first, DIP's yes before making | ads of the site and band, never Vera (it uses its own voices) | marketing, video
- 2026-12-31 | Story Audit guide (DIP's PDF) | skill story-audit; scripts in GitLab docs/plans/story-scripts-2027.md | finding why reels win, next scripts | all content chats
- 2026-12-31 | Skill cinematic-scroll-websites (DIP's link) | .claude/skills/cinematic-scroll-websites | pages where scrolling plays a film | site, design
- 2026-12-30 | Two zips from Drive: signal-run (3D film template), code-cartoon (drawn cartoons) | skill code-cartoon; signal-run stays in Drive | reels without filming or credits | reels, video studio
- 2026-12-30 | Selling plan 2027: buyers, funnels, price ladder, pitches (draft) | GitLab site repo docs/plans/selling-2027.md | any offer, post, page or Vera script that should lead somewhere | site, social, marketing
- 2026-12-30 | Claude Academy (free courses with badges) | https://academy.claude.com, study pack in DIP's Drive | DIP earns the badges himself; only earned ones go on the CV | career
- 2026-12-30 | Six sellers prompt (Hormozi, Komodina, Pogue, Taki, Keuilian, Haynes) | skill selling-brain, agent selling-machine | offers, prices, funnels, pitches, Vera's selling scripts | all content and selling chats
- 2026-12-30 | Music Marketing folder (101 files: books, course, scripts) | skill `music-marketing` | every post, script, pitch, sale, interview | all content chats and agents
- 2026-12-30 | Guide "What to Build With Claude" (4 projects) | https://charliehills.ai/guides/what-to-build-with-claude | getting found on Google, 3D bookshelf, own connector, team helper | site, supervisor
- 2026-12-30 | Two skill zips: nonstop, agent harness setup | skills `nonstop`, `harness-audit`, `learn-from-corrections` | long jobs, clean memory | all
- 2026-12-30 | Audience guide (Romanian) | skill `target-audience` | who we speak to | all content chats
- 2026-12-30 | Free Claude Code guide (PDF) | `pc-brain/` | running a helper on DIP's own PC | local studio, supervisor
- 2026-12-30 | Vera's full kit | Drive, Vera's folder; skill `vera-presenter` | anything Vera says or shows | site, social, video
- 2026-12-28 | 55 links: picture, video and agent tools | `docs/TOOLBELT.md` | free pictures and video on the PC, coding helpers | video studio, supervisor
- 2026-12-28 | Agent library (283 agents) | `node scripts/agents/library.mjs find <words>` | a specialist for one task | all
- 2026-12-27 | 1,000 open skills | `node scripts/skills/library.mjs find <words>` | a method nobody has installed yet | all
- 2026-12-27 | Book "PreSold" | GitLab site repo, living playbook | pages that explain before they sell | site, marketing
- 2026-12-26 | Career files | private, Career chat (`career-lead`) | jobs only | career
- 2026-12-26 | Study files | private, Scholar chat (`scholar-lead`) | PhD and grants only | scholar
- 2026-12-26 | Band's official lyrics, videos, logos | Drive, Bleeding Debts folder | every quote and clip: word for word | all content chats
