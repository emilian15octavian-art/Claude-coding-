# BD316 Studio v9.0: roadmap A to Z

Owner: Dip. Started 30 December 2026, after v8.0.0. Status: **planning + research running**.

## The rule for v9

v9 ships only when all three are true:
1. Every feature in the app has an automated test that uses it the way a person does (typing, taps,
   drags, scrolls, reloads, export), and the whole suite passes on the exact files inside the APK.
2. The beginner and pro testing agents have re-run their full journeys on the v9 build and every
   blocker and major finding they logged is fixed and re-tested.
3. **Dip has tested v8.0.0 and sent his notes, and every note is fixed and covered by a test.**

No feature goes in the release notes unless it is built, tested and passing. Anything that can't be
done fully gets cut from v9 or finished; the release never goes out with a half-done item.

## A. Inputs (running now)

| Input | Who | Output |
| :--- | :--- | :--- |
| Dip's v8 test notes | Dip | added here when they arrive (required) |
| Beginner journeys on v8 | amateur persona agent | `docs/qa/v9-persona-amateur.md` |
| Pro editor journeys on v8 (measured) | pro persona agent | `docs/qa/v9-persona-pro.md` |
| Open-Higgsfield repos, templates, test tools | scout agent | `docs/research/v9-scout.md` |

## B. Workstreams (filled in from the inputs, then built in this order)

1. **Fix list from Dip + the personas.** Every blocker and major item, each with its own test.
2. **Generate studio (Open-Higgsfield).** A prompt-bar studio for images and video inside the editor,
   built from the open-licensed Open-Higgsfield projects the scout vets (MIT/Apache/CC0 only; the
   unlicensed one is used for ideas only). It runs in three tiers, chosen automatically:
   - **On the phone:** the small models that really fit a phone (each one named with its size and
     licence in the scout report), working offline.
   - **On the PC worker:** the large open-weight models through ComfyUI on Dip's PC, over LAN/Tailscale.
   - **Online with your own key:** cloud models, only with Dip's key, and paid runs only after Dip's OK.
   Results land in the media library and drop straight onto the timeline.
3. **Templates.** More licensed viral formats, transitions and text animations from the scout's
   sources, plus a template finder: search, preview and "templates like this video".
4. **Smarter AI team.** Each AI helper gets a test showing that its output changes the edit the way
   it says it does.
5. **Pro editing parity.** From the pro report: precision trimming, keyboard shortcuts on PC,
   keyframe easing, audio meters/ducking, and the other gaps it measures.
6. **Phone speed and stability.** Size, start time and memory budgets that fail the build when they
   are crossed.

## C. The test gate (grows with every workstream)

- `release100.mjs`: 100 human-style checks (v8), extended with a section per new feature.
- `speech.mjs`: talking videos (v8).
- **New:**
  - persona journeys (beginner and pro) as repeatable scripts;
  - accessibility (axe-core);
  - visual regression (screenshot diffs);
  - performance budgets;
  - a Generate-studio test for each tier.
- Every suite also runs on `android-app/www` (the APK's files) before release.

## D. Timeline

1. Research and persona reports.
2. Dip's v8 notes.
3. Final v9 plan in this file.
4. Build in slices, each with tests.
5. Full gate.
6. Persona re-run.
7. Release.
