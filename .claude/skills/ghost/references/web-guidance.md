# Modern Web Guidance

[Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance) is Google
Chrome's open source skill for coding agents: tested guides on native browser features,
their browser support and their fallbacks. Models tend to write the web of a few years
ago; this is how the studio checks what the browser can do now before writing UI code or
adding a library.

It runs through its own command line tool, so there is nothing to install and the guides
are always current. It needs Node 22 or later and network access.

## Look up a guide

```bash
npx -y modern-web-guidance@latest search "light dismiss dialog" --telemetry=false
npx -y modern-web-guidance@latest retrieve "light-dismiss-a-dialog" --telemetry=false
```

- Search in English, 2-5 words, one capability at a time: `"responsive data table"`, not
  `"table"` and not `"React orders table with dark mode"`. Leave out framework and product
  names.
- Judge results by their description. If nothing fits, rephrase once, then carry on
  without a guide. Never force an unrelated one.
- `retrieve` takes several IDs separated by commas. A long guide is saved to a temporary
  file whose path is printed; read that whole file.
- `--telemetry=false` stops the tool from sending usage data, including search queries, to
  Google. Keep it on every command unless the user is happy to share it.

If the official skill is already installed, use that instead and follow its workflow.

## When to use it

| Phase | Use |
|---|---|
| 3 Build, scaffold | Before the shell and `ui.tsx`: search each native pattern they need (dialog, sheet, tabs, form fields, scroll areas) |
| 3 Build, developers | Before each new UI pattern or client-side dependency in their files |
| 4 Motion | Before screen transitions, enter and exit animations, scroll effects |
| 4 Audit | Scan the finished code, and look up the fix for each accessibility, form or performance issue |

Skip it for the backend, build tooling, copy changes and Figma work.

## Browser support

- Agree the target at kickoff and write it in the project's `CLAUDE.md`, for example
  `This project's Baseline target is Baseline 2024.` With no target, the guides assume
  Baseline Widely available.
- When a guide uses a feature outside the target, build the fallback it recommends.
- Say in the phase report which features rely on a fallback, and which browsers you could
  not test.

## What wins in a conflict

1. The user's direction and the Studio rules. A guide decides *how* something is built,
   never how it looks. Motion stays single-pass, gentle and `prefers-reduced-motion` safe.
2. The stack the user agreed to. Adapt the vanilla examples to it; do not swap out a
   working library mid-build.
3. The guide, over what the model remembers.

**The phone frame.** `showModal()` and `popover` render in the browser's top layer, which
ignores the frame's clipping and positions against the whole window. On the desktop view a
native sheet will escape the device frame. Where the project has a frame, keep sheets as
layers inside it and take the guide's focus, Escape and scroll-lock behaviour; use the
native element directly on sites with no frame.

## Audit scan (Phase 4)

```bash
npx -y modern-web-guidance@latest legacy-scan ./src --json --telemetry=false
```

It covers only part of the guides, so a clean scan is not proof of modern code. Check each
finding against its `keepWhen` and `dropWhen` notes, drop the false positives, retrieve the
guide for the rest, fix, and run it again on the changed files. Kept fallbacks will still
show up; never edit safe code just to reach zero.

## Credit

Modern Web Guidance is made by Google Chrome and contributors. Code is under Apache 2.0,
guides under CC BY 4.0. None of its files are included in Ghost Studio. If you copy guide
text into a project, credit it and link the source.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
