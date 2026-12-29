# Changelog
- 2026-12-29: first version, from the work audit in docs/plans/skill-factory.md.
- 2026-12-29 (first real release): checks that name a date go stale (the worker check wanted Christmas within 26 weeks and failed by itself on 28 December): compute dates from today. A failure seen once in the full check is real until explained: slow the browser down (CPU throttle) before calling it random. A new check must fail on the old build first.
