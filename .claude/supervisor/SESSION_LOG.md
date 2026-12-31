# SESSION_LOG (append-only: one `## <UTC time> <who>` entry per session or bus task; never edit old entries)

## 2026-11-26 hub setup (from root STATE.md)
- Fixer bot live, Courier ordering fix, Hook Reel studio, graphify/rtk/claude-code-router audited and installed.

## 2026-11-27 live 99d5211 (from root STATE.md)
- Photo & Video Lab live; Real-ESRGAN hi-res on branch (40b39ee); IG features + cross-posting adapters merged (3098ec0).
- ea6b3ee: Promoter plans every day (calm back-off removed, TikTok gap).

## 2026-11-27T14:30Z supervisor setup
- Added .claude/supervisor ledger (STATE, TASKS, DECISIONS, this log), SessionStart/PreCompact/Stop hooks, .claude/bus
  cooldown failover runner, .claude/router tiers + `npm run claude:routed`, scout/builder agents. Root STATE.md -> pointer.

## 2026-12-02T17:38Z viral gate + catch-up
- Live 4c6d9ad (Promoter daily). Branch: Phase A merged, viral score gate (2b59491), Lab fixes, ledger/bus, deps 0 vulns, admin stale-key fix, media inspector + MCP pre-install, 2 Phase 1 plans saved. Next: Phase A Omega fixes, REFS.md, then full check + deploy ask.
- 2026-12-02T17:41Z REFS.md written (43 lines).

- 2026-12-02T18:50Z M-1 done (837a014): heal.js tames View Transition rejections + play regression; gallery HTML 131->89 KB + html budget check. Nested-worktree build needs vite tsconfig path (not committed).

## 2026-12-03T13:00Z release candidate eb55983
- Palace merged (fbb2146) + CLAUDE.md 23 checks (eb55983), pushed. Old check run aborted (worktree checkout refused: stale runtime.mjs edit) -> discarded, rerun on eb55983. Omega reviews running: posting round 3, Palace. A-UX1 agent still running. Next: act on vetoes, then ask band to deploy via question box.

## 2026-12-03T14:30Z release a625b2d live
- Band approved via question box; pushed GitLab + Codeberg main. /version.json = a625b2d; merge watcher 11 pages, 27/27 files OK; live-audit 22 pages x 2 widths, 0 problems; /palace/ 200. Branch ahead: A-UX1 (80e5b12) + review fixes 6a65f04, reviewed PASS, supervisor 14/0 -> next release after full check.

## 2026-12-04 session_017gMmfEYS8ZwasbREmFsZfm
- Supervisor hardening 075058d: run-supervisor.mjs, retry cap 6, UserPromptSubmit reset, 21 hook tests; 22/22 + hive:sim.
- 2026-12-08 HG-6 4b14ecd: Holy Ghost cyber-security niche, 347-link library (credit Eva Benn), admin section, checks.
## 2026-12-09T14:10Z release d339843 (own domain + app fix) - DIP approved via question box
23/23 + hive:sim + independent review (SHIP; review fixes applied: progress carry-over, app-mode exemption, www → apex,
doctor Codeberg path). Pushed GitLab + Codeberg main (Codeberg remote corrected to d8one096). Post-deploy running.

## 2026-12-09 17:50 release 6fef0a6 live (session_017gMmfEYS8ZwasbREmFsZfm)
- DIP approved all: release-gate 6fef0a6 23/23 + hive:sim clear, pushed GitLab main (Codeberg already in sync), live after ~9 min; merge watcher + live audit clean. AS-1 part 1 (phone dock, hidden duplicate file buttons, 44 px editor targets, overflow fixed) committed next.

## 2026-12-10T03:20Z release 6aeafbb (SITE slice 1) - DIP approved via question box
- release-gate 6aeafbb 23/23 + hive:sim clear; independent review FIX findings resolved in 6aeafbb (humaniser lines,
  ranges, abbreviations, Arabic comma; pager a11y). Pushed to GitLab + Codeberg main (fast-forward from 6fef0a6).
- Rollback: revert on main (or push 6fef0a6) and Cloudflare redeploys.

## 2026-12-16T19:30Z release 1eb48ed live (QR/press by session_017gMmfEYS8ZwasbREmFsZfm, DIP approved; includes trendScout fix 15f4595 + skill finder 15d3e12)
- post-deploy: live, merge watcher 11 pages + 30/37 files, problems [], routes all 200, live audit 22 pages x 2 widths 0 problems
- trendScout first live run 18:38Z: ok, no crash, "YouTube skipped (403)"; Bluesky gave no posts for that topic

## 2026-12-17 release 518bda8 live (DIP approved via question box)
- gate 518bda8 24/24 + hive:sim clear; reviewer: ship (download-link prefetch fix included)
- post-deploy: live, merge watcher 11 pages + 30/37 files, problems [], routes 200, live audit 22x2 pages 0 problems
- Codeberg mirror NOT updated: Codeberg blocks this cloud IP (429 "Your IP address has been blocked"); mirror stays on 1eb48ed until pushed from another machine

## 2026-12-18T14:05Z release 5455728 live (released by session_017gMmfEYS8ZwasbREmFsZfm, DIP approved in that chat)
- includes Promoter fix 54d63f0 (GROW-8), doctor Codeberg message 7af7d51, adopted skills f1b578d + empty-catch fix 5455728
- post-deploy: live; merge watcher 11 pages + 30/37 files, problems []; routes 200; live audit 22x2 pages, 303 links, 0 problems
- Codeberg mirror not updated (blocks the cloud IP)

## 2026-12-23 release d79c0b4 live (DIP approved via question box)
- gate d79c0b4 24/24 + hive:sim clear; includes GROW-9 trial-reel fix 65873a1, peer security overrides 5e09093, AS-2/AS-4 Hook Reel work
- post-deploy: live; merge watcher 11 pages + 30/37 files, problems []; routes 200; live audit 22x2 pages, 303 links, 0 problems
- Codeberg mirror not updated (blocks the cloud IP)

## 2026-12-23 release 23c0324 live (DIP approved via question box)
- gate 23c0324 24/24 + hive:sim clear; reviewer: Metricool ship, leak regex fixed per review (first line only)
- includes GROW-10 Metricool read-back schema/threads/pause/error naming (d18511c) + leak rule (23c0324)
- post-deploy: live; merge watcher problems []; routes 200; live audit 22x2 pages, 303 links, 0 problems

## 2026-12-23 release f27fb0d live (DIP approved via question box)
- RM-06 milestones count by themselves (+ review fixes); gate 24/24 + sim clear; post-deploy: live, merge watcher problems [], routes 200, live audit 0 problems; live milestones launch 1/1, founders 0/10 (Ko-fi list empty), newsletter 0/100 (typed)

## 2026-12-23 releases ba10d3e, 23b7d21, a12130e live (released by session_017gMmfEYS8ZwasbREmFsZfm with DIP OK)
- carry LANG-1: one-language share previews, mixed-language caption hold, news slugs in 14 languages; /n/ checked live in ro/de/hu/sr

## 2026-12-23 release d761e54 live (released by session_017gMmfEYS8ZwasbREmFsZfm with DIP OK)
- carries ZT (daily site check: 14 home pages + palace/play/fan/news, comic-late flag) with Christmas bulletin + newsroom; post-deploy clean per peer

## 2026-12-23 release 98b49c2 live (released by session_017gMmfEYS8ZwasbREmFsZfm with DIP OK)
- carries GROW-11 (IG stories + features via Composio) and GROW-12 (one Metricool post per item, budget 18/month reels-only, pause until the 1st, THREADS_CREATE_POST) + peer social overhaul; post-deploy clean per peer

## 2026-12-23 release bea3d73 live (released by session_017gMmfEYS8ZwasbREmFsZfm with DIP OK)
- free AI caption writer off (promo.aiCaptions): it invented facts; post-deploy clean per peer

## 2026-12-24 release a3227c1 live (released by session_017gMmfEYS8ZwasbREmFsZfm with DIP OK)
- desk de-dup + band jobs never evicted, January feast bulletins, D.O.M. full screen + fixed Ko-fi support answer + honestLinks; post-deploy clean per peer
- D1-savior reel queued my1fzdxdnyx 25 Dec 16:30Z IG+FB (standing viral-gate rule, score 86)

## 2026-12-24 release bc71529 live (DIP approved via question box)
- WHEN: Studio shows real posting time, pushed-back and skipped posts; gate 26/26 + sim, reviewer fixes in; post-deploy: merge watcher [], routes 200, 22 pages x 2 widths 0 problems; live studio returns postsAt + wake

## 2026-12-26 release 9df9cf6 live (DIP: "Yes make it live")
- AETHER living light (2 moving layers, day+night, reduced-motion breathing, print white); review fixes in; check:experience + check:interactive + check:buttons updated. Gate 27/27 + sim clear. Post-deploy: live, merge watcher [], routes 200, 22 pages x2, 0 problems. Rollback: revert 9df9cf6 range on main.

## 2026-12-30 release 5df900b live (peer session, DIP approved there)
- Vera on home page + range streaming; includes CAP3 Instagram 3-a-day cap (988f93c, b44101a) and PLAN-DATE (6d9b991). Scheduling paused per DIP ("Solve issues, not scheduling for now").

## 2026-12-31 release c52581d live (DIP approved via question box)
- gate 27/27 + hive:sim clear; home quiz (7303219), KB-FILLER (662a126), npm audit fix (c52581d). Post-deploy: version live, merge watcher [], routes 200, 22 pages x 2 widths, 314 links, 0 problems. Rollback: revert on main -> 5df900b.
