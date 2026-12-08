# The Libraries It Searches

Checked 2026-12-07.

## The Main Library

The open directory of agent skills run by Vercel: https://skills.sh. A skill there is a folder with a `SKILL.md` file, the same format Claude Code reads, so the skills work in Claude Code (and in other coding agents too).

- **How it counts.** The board ranks skills by installs counted anonymously by its `skills` installer. A skill shows up once somebody installs it with that tool. The "All Time" tab shows how many skills are listed; on 2026-12-07 it read 1,679,788. Any skill installed at least once can be on that board, and skills.sh's own API marks some listed skills as copies of others, so many are small or repeated. `finder.py count` reads today's number. ([how it is ranked](https://www.skills.sh/docs))
- **Search.** `https://skills.sh/api/search?q=<words>&limit=<n>` answers with each skill's id, its source (the GitHub `owner/repo`), its name and its installs. It is the same public search the official installer uses for `npx skills find`. Multi-word searches match by meaning. ([the installer's search code](https://github.com/vercel-labs/skills/blob/main/src/sources/search.ts))
- **Security checks.** skills.sh shows checks by outside security firms for each skill (Gen Agent Trust Hub, Socket, Snyk, and on some skills Runlayer and ZeroLeaks), each with pass, warn or fail. The finder reads them at `https://skills.sh/api/v1/skills/audit/<id>`. A skill installed only recently may not have them yet. ([API reference](https://www.skills.sh/docs/api))
- **Its other API** (`/api/v1/skills/...` for listings and file contents) needs a Vercel sign-in token, so the finder does not use it. It reads files from GitHub instead.
- skills.sh says plainly that it cannot guarantee the quality or safety of every skill and asks people to review skills before installing. That is what the finder's check is for.

## GitHub, The Second Library (Full)

With a free token, the finder also searches GitHub for public `SKILL.md` files that match the job. This finds skills nobody has installed through skills.sh yet. They have no install count, so they rank on fit, publisher, freshness and what is inside. GitHub's code search needs a token, allows 10 searches a minute, and looks only at files under 384 KB on each project's main branch. ([GitHub search API](https://docs.github.com/en/rest/search/search))

Without a token GitHub allows 60 lookups an hour from one internet address; with one, 5,000. ([rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api)) Reading one skill takes about three lookups (its project, its file list, its last change), fewer when two skills share a project. The files themselves come from raw.githubusercontent.com and do not use up lookups.

## The Official Installer (Optional)

The finder installs skills itself: the exact files it checked, at the version it checked. Some people prefer the official tool. It needs Node.js 22.20 or newer ([the installer's README](https://github.com/vercel-labs/skills)). For a skill with the id `owner/repo/name`, the command that puts it in Claude Code for every project is:

```
npx skills add https://github.com/owner/repo --skill name -g -a claude-code
```

Say three things before anyone runs it: it fetches the newest version, which may differ from the files the finder checked; it runs skills.sh's own security check and warns when one flags the skill; and it sends anonymous install counts to skills.sh unless `DISABLE_TELEMETRY=1` is set. Run it only on the owner's yes.

Node.js: https://nodejs.org/en/download (the LTS version). On Windows, `winget install -e --id OpenJS.NodeJS.LTS` also works. On a Mac, `brew install node`.

## Where This Came From

The idea comes from `find-skills` by Vercel Labs, the most installed skill on skills.sh (MIT licence, https://github.com/vercel-labs/skills). This finder is a separate rebuild for business owners, written fresh: it starts from the jobs of a business, reads every file of a skill before recommending it, and installs only the files it checked. No text of the original is reused.
