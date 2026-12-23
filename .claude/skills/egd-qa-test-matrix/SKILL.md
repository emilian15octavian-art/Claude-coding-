---
name: egd-qa-test-matrix
description: Build a coverage matrix that shows what must be tested, on which configurations, and at what milestone confidence level.
origin: everything-game-dev-code
category: qa-release
---

# QA Test Matrix

## Purpose
Build a coverage matrix that shows what must be tested, on which configurations, and at what milestone confidence level.

## Use When
- a milestone or release is approaching
- test scope is unclear
- platform and feature combinations are multiplying

## Inputs
- feature list
- platform list
- risk areas
- release gates

## Process
1. map features to platforms, states, and risk classes
2. define must-pass versus nice-to-have coverage
3. highlight unsupported or unowned combinations
4. link each coverage area to owners and evidence sources
5. update the matrix as scope changes

## Outputs
- QA test matrix
- coverage gaps
- ownership map
- test-pass priorities

## Quality Bar
- every shipped feature is covered with at least its happy path, key edge cases, and failure handling
- each test case states preconditions, steps, and an observable expected result
- coverage is traceable: every GDD acceptance criterion maps to at least one test case
- platform and device variations appear as explicit matrix axes, not assumptions

## Common Failure Modes
- test cases written from implementation knowledge instead of player-facing behavior
- matrices that grow stale as features change, testing what no longer exists
- edge cases and failure paths omitted because the happy path passes
- no traceability, so removed features leave orphan tests and new ones ship untested

## Related Agents
- qa-lead
- release-manager
- producer

## Related Commands
- qa-plan
- release-check
- verify

## Notes
- Keep this skill aligned with the relevant rules layer and current project documentation.
- If engine-specific constraints materially change the workflow, hand off to the matching engine skill or engine-specific reviewer.

---
Imported 23 Dec 2026 from https://github.com/MRCalderon3D/everything-game-dev-code (MIT; licence in .claude/library/vendor-licenses/). Our site's games are plain JavaScript on a canvas in public/play/ (games.js, games2.js, sprites.js, chip.js): apply the ideas there, keep the band's rules (no copying existing games' names, characters or art; touch targets >= 44 px; reduced motion = a gentler version).
