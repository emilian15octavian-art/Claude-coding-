# Video stack: Bleeding Debts 316 (installed 9 Dec 2026)

Installed in `/home/user/.claude/skills/`. These are reinstalled from source if the container resets.

| Skill | Source | Why it's here |
|---|---|---|
| hyperframes, hyperframes-cli, media-use, reverse-any-video, style-sampling | github.com/heygen-com/hyperframes (Apache-2.0) | Most-starred agent video renderer. Covers vertical clips, music videos, captions, and rebuilding a viral reel's structure ("reverse-any-video") |
| remotion-best-practices, remotion-captions, remotion-render | github.com/remotion-dev/skills | Reliable renders and word-timed captions. Check the Remotion license before any commercial use |
| video-use | github.com/browser-use/video-use (MIT) | Edits raw phone footage by conversation: cuts, grade, subtitles. Transcription needs an ElevenLabs key, which is connected in Composio |
| ffmpeg-skill | github.com/kajisho5/ffmpeg-skill (MIT) | Local, no-key edits: reframe to 9:16, loudness, platform exports and checks |

Already available in this session: OpusClip AI Producer (connector), Higgsfield (connector; it has `virality_predictor` and `tiktok_publish`), and Canva.

## Data sources
- Awesome list with 641 repos, each security-graded, plus a 16-skill head-to-head test (11 Oct 2026): https://github.com/zhuyansen/awesome-claude-video-skills
- Fastest result in that test was explainroo. remotion-dev/skills was the most reliable renderer. hyperframes was the slowest (23.5 min per 15 s clip) but has the richest toolset.
- Music-video references: JohnHeibel/PDoomVideo, EGSECDA/vocaloid-style-mv-pipeline
- Shorts: AgriciDaniel/claude-shorts (cuts long footage into shorts)
