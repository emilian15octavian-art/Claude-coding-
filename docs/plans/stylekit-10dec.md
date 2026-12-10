# BD316 Style Kit: DIP's Four Editors pack in every chat and the hive (DIP 10 Dec 2026)

DIP: "make sure all content creation and scheduling, editing etc from all chats in claude code and hive admin page
have converted compressed and added all these plugins for editing video automated generation, all media types".

## Hard limit (licence, read in full 10 Dec)
Use, change, put into our own work, publish finished work anywhere. Never sell, redistribute, give away, put in a
product, or transfer the raw files to third parties over networks. So the raw files never go into git, the public
site, the public Clipper, a download, or a third-party AI/upload service. Finished media only.

## Design
1. **Catalog** `.claude/library/stylekit/catalog.json`: every file of the pack (5,678): pack, folder, title, type,
   size, Drive id. Names and ids only, no content. Built from the read-only inventory.
2. **Looks** `.claude/library/stylekit/looks.json`: BD316 looks (dark red/black metal, church light, VHS memory,
   cyber glitch, Nolan grit, B&W), each = LUT + overlay + transition + SFX picks by Drive id, with strength.
3. **Tool** `scripts/tools/stylekit.mjs` (ffmpeg, any media):
   - `need <look>` prints the Drive ids/titles to fetch;
   - `apply --look <name> --in <file> --out <file> --kit <dir>` grades video or photo with the LUT, blends the
     overlay (screen), adds the transition at cuts and an SFX hit for video, normalises audio; photos get LUT +
     overlay frame; audio gets the SFX intro/outro and loudness;
   - `compress --in <dir> --out <dir>` makes the light mirror: LUTs kept (already small), wav → 48 kHz opus 128k,
     overlays/transitions → 1080x1920 and 1920x1080 H.264 CRF 22, 10 s max, png kept. Runs on DIP's PC over his
     synced Drive folder (23.7 GB → expected ~3 GB); the mirror stays private (his PC + his Drive).
4. **Skill** `.claude/skills/bd316-stylekit/`: how any chat fetches files (Composio GOOGLEDRIVE_DOWNLOAD_FILE →
   private URL → session scratchpad), applies a look, and the licence rules. Registered in tool-registry; peers told.
5. **Hive admin page (next slice, needs a release):** Studio "Look" picker; admin-only worker route that streams a
   kit file from Drive for the admin's own browser editor (key-gated, never public, never cached by the CDN).
6. **Automation:** lyric-reel and the reel builders call `stylekit apply` with the song's look before upload.

## Steps
- [x] S1 catalog + looks + tool + skill, tested on a real band reel and photo (cloud).
- [x] S2 tell every chat (send_message) + tool-registry + DECISIONS rule.
- [ ] S3 PC compress guide + run on DIP's PC (needs his PC online).
- [ ] S4 admin Look picker + admin-only route (worker), tests, release with DIP's OK.
- [ ] S5 lyric-reel / reel builders use looks by default.
