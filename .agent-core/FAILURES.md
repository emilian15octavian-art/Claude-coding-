# Failures solved (append with `node scripts/deterministic/knowledge.mjs failure ...`)

Format per entry: Symptom · Root cause · Fix / workaround · Guardrail. Real incidents only.

## 2026-11-26 · pytest silently skipped by the verify-work script
- **Symptom:** `check.sh` reported "no gates detected" on a Python repo with tests.
- **Root cause:** detection used `ls tests/test_*.py tests/*_test.py`; one glob missing made `ls` fail, so the whole condition was false.
- **Fix / workaround:** detect with `find` (either pattern), independent of optional globs.
- **Guardrail:** 5 scenario tests in a temp repo (clean, failing test, skip-hidden bug, deleted assertion, deleted tests).

## 2026-12-04 · Skill hunter installed four unrelated skills
- **Symptom:** a `--dry-run` actually copied 4 skills into `.claude/skills/`.
- **Root cause:** a helper `import`ed `hunt.mjs` to call `vetSkill`; the module ran `main()` on import.
- **Fix / workaround:** guard entry points with an argv/`import.meta` check; removed the uncommitted installs.
- **Guardrail:** "import must NOT run main" check; same guard in every new CLI script.

## 2026-12-04 · Folded YAML descriptions read as ">-"
- **Symptom:** portfolio showed `>-` as a skill's trigger keywords; validation passed with no real description.
- **Root cause:** naive frontmatter parser took the block-scalar marker as the value.
- **Fix / workaround:** gather the indented lines after `>`/`|` markers.
- **Guardrail:** self-tests "folded YAML description parses" and "empty folded description fails".

## 2026-12-04 · Refusal text flagged as spam
- **Symptom:** `tiktok-growth`/`instagram-growth` rejected for "spam-automation".
- **Root cause:** the rule matched "buy followers" inside the skills' own refusal guidance.
- **Fix / workaround:** negation-aware line check; eval/test fixtures exempt.
- **Guardrail:** self-tests "refusal text is not spam" and "spam outside fixtures still blocked".

## 2026-12-04 · Substring keyword matching misrouted skills
- **Symptom:** `architecture-optimization` filed under UX ("ui" in "build", "cro" in "micro"); Claude Code hooks routed as viral hooks.
- **Root cause:** `includes()` substring matching; no exclusions for homonyms.
- **Fix / workaround:** whole-word regex matching plus per-intent exclusions.
- **Guardrail:** self-tests "no substring matches" and "claude code hooks are not viral hooks".

## 2026-12-04 · Headless claude -p denied its own Bash calls
- **Symptom:** `permission_denials` in JSON output; stderr "Ignoring N permissions.allow entries ... workspace has not been trusted".
- **Root cause:** project allow-lists and hooks only apply in trusted folders; fresh checkouts are untrusted.
- **Fix / workaround:** runner passes `--allowedTools` explicitly; CI sets `hasTrustDialogAccepted` in `~/.claude.json`.
- **Guardrail:** second headless test showed 0 denials; anti-pattern logged on the blackboard.

## 2026-12-04 · Temp cleanup would have deleted CLI runtime files
- **Symptom:** reclaimer dry run planned to delete `/tmp/claude-preload.out` and `.pid` files.
- **Root cause:** cleanup matched the broad `claude-` prefix, which the Claude Code CLI also uses.
- **Fix / workaround:** only old `*.log` files and our own temp prefixes; folders idle < 48 h always kept.
- **Guardrail:** dry run is the default; blackboard anti-pattern.

## 2026-12-08 · skill-finder said 'try again in a minute' for a permanent 403
- **Symptom:** vet reported 'GitHub answered with error 403. Try again in a minute.' for every candidate
- **Root cause:** the cloud proxy blocks /repos/* for repos not attached to the session; the finder treated any non-rate-limit 403 as temporary
- **Fix / workaround:** explain a plain 403 as a network/policy refusal and say where it works (PC, Actions)
- **Guardrail:** knowledge fact cloud-github-api-scope; message text checked in the vet run

## 2026-12-08 · Beat sheet put the hook payoff outside the 3-second window
- **Symptom:** beat-timer printed 'payoff by 3.749s' for a 0-3 s hook at 140 BPM, offset 0.32
- **Root cause:** payoff searched for the first downbeat after 2.5 s with no upper bound
- **Fix / workaround:** take the last downbeat within 1-3 s, else the last beat before 3 s
- **Guardrail:** self-test 'payoff stays inside 3 s (140 bpm, offset 0.32)'

## 2026-12-16 · daily-skill-hunt failed daily at PR step
- **Symptom:** daily-skill-hunt failed every day at the PR step; manual rerun failed at push
- **Root cause:** Repo forbids Actions from opening PRs; branch name skills/daily-DATE collided on a same-day rerun
- **Fix / workaround:** Fallback: issue with compare link; branch name gets GITHUB_RUN_ID
- **Guardrail:** autopilot-health.yml opens one issue when any workflow's latest run fails

## 2026-12-30 · BD316 Studio: typed captions lost on the phone (v7)
- **Symptom:** Dip typed captions in "Edit text" and they were not saved
- **Root cause:** the textarea was only read by the red Done button; ✓, tap outside and back discarded it. Every UI test set text through code, never by typing
- **Fix / workaround:** every text box saves on input (liveText), one undo step per typing session, draft saved 400 ms after the last key; sheet close finalises
- **Guardrail:** studio/test/release100.mjs checks 17-32 type with the keyboard and close the box every way; skill app-release-qa: a feature is tested only when the test does what a finger does

## 2026-12-30 · BD316 Studio: timeline drags dropped the finger
- **Symptom:** trimming stopped after the first move; clip end could not be trimmed; short effects could not be moved; ✕ on the preview did nothing
- **Root cause:** pointer capture on elements the timeline re-renders or moves (capture is released when the element leaves the page); transition button above the trim handle; trim touch area covered a 16 px block; wrap's pointer capture retargeted the ✕ click
- **Fix / workaround:** track(pid) follows the finger on window; selected clip and its handles above transition buttons; touch areas only grow outward; ✕/✎ return before capture
- **Guardrail:** release100 checks 34-58 (real mouse drags at fit zoom, element-under-finger reported on failure)
