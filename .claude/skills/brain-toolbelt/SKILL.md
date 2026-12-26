---
name: brain-toolbelt
description: Opens DIP's shared brain from the site repo - every skill and tested tool from the links he sent (ghost and ghost-scroll design studio, YouTube yt-*, content-loop, reverse-api-engineer, uv, rust, career, linkedin, git-hunt, claude-real-video, jadx, radare2 and more). Use before building or designing anything from scratch, when a tool is missing, when a task is slow or repeated, or when DIP names a link, repo or tool he already gave.
---

# Brain toolbelt

The site repo holds only site skills. The rest live once, in the brain repo, so there is a single copy to keep current.

```bash
node .claude/tools/brain.mjs find <words>   # which skill fits
node .claude/tools/brain.mjs get <skill>    # prints the path: read that SKILL.md and follow it
node .claude/tools/brain.mjs tools          # every link DIP gave and whether it works
node .claude/tools/brain.mjs tool <id>      # installs and tests one tool here
```

- Website look, scroll stories, references → `ghost`, `ghost-scroll`. Social posts → `content-loop`, `yt-*`. Saving tokens → `token-economy`, `git-hunt`.
- Site rules in `CLAUDE.md` win over any skill. Paid generation, releases and messages in DIP's name still need his yes.
- A tool is "added" only when `tools` shows it as working (priority 0 rule). New links go into the brain repo, not here.
