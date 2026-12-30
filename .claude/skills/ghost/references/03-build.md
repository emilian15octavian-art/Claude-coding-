# Phase 3 - Build

Read [lessons.md](lessons.md) and [web-guidance.md](web-guidance.md) first.
For a landing page or showcase, also read [landing-techniques.md](landing-techniques.md)
and check [components/](../components/README.md) before building an effect by hand. If the
direction calls for 3D, a scroll story, a game or generated pictures, open the matching guide from
"Extra depth" in SKILL.md now, before scaffolding.

## Scaffold it yourself, then fan out

Build the shared foundation in the main loop so the developer agents never need to touch
shared files:

1. `npm create vite@latest prototype -- --template react-ts`, then Tailwind v4
   (`@tailwindcss/vite`), framer-motion, lucide-react, the chosen font package.
2. **Tokens** in `src/index.css` under `@theme`, named exactly like the Figma variables.
3. **Types** for the domain model.
4. **Mock data** from the UX spec, with real photos copied into `src/assets`.
5. **Pure logic** in its own module (in a bill-splitting app, `balances.ts` computed shares, net balances
   and a min-cash-flow debt consolidation). Results are *derived* from the data, never
   hardcoded - an assessor will check, and a demo that wanders off script must still tell
   the truth.
6. **The store**: a reducer plus a deterministic demo timeline. Simulated events
   (friends joining, votes, payments) fire after user actions, never on wall-clock time,
   so the demo can't run ahead or stall. Derive everything the timeline does from state
   (vote for whatever options exist, pay whatever transfers exist).
   Add a dev-only hook (`if (import.meta.env.DEV) window.__app = {...}`) and an action
   log for testing.
7. **The component library** (`src/components/ui.tsx`) - the code twin of the design
   system: same names, same states. Look up the native pattern for each interactive
   component in Modern Web Guidance before writing it.
8. **The app shell**: a phone frame at native size on desktop
   (`box-content` so the border doesn't eat the screen), full-bleed on phones.
9. **Stub files** for every screen and sheet, already imported and rendered, so each
   developer just fills a default export.

Commit, then run developer agents in parallel with **exclusive file ownership** (brief in
[agent-briefs.md](agent-briefs.md)). They report gaps in shared files instead of editing
them; you fix those in the main loop.

## Integrate

- `npm run build` must pass (the only real type check).
- Walk the full scenario through the dev hook and check every number against the spec.
- Fix gaps the developers reported.

## Deploy early

Add `netlify.toml` before the first deploy:

```toml
[build]
  command = "npm run build"
  publish = "dist"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

Without it Netlify serves the raw source and the page is blank.

Deploy from a clean copy (Netlify rejects a folder containing `.git`):

```bash
node <skill>/scripts/deploy-copy.mjs ./prototype <scratch>/deploy-clean
```

then run the Netlify deploy from that folder. Create the GitHub repo private until
submission.

**Gate:** send the user the live link and the demo path to try on their phone.

---

Part of Ghost Studio by Federico Vietti ([@effe-exe](https://github.com/effe-exe)), CC BY 4.0.
Keep this credit in copies and adaptations.
