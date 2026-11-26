---
name: course-ingest
description: Learn from courses, decks and videos - turn .pptx (slides + speaker notes), PDFs, audio/video and permitted course videos into cited notebooks, then into skills, labs and a practice exam; for free tracks like Anthropic Academy, Hugging Face, Kaggle Learn, Google Cloud Skills Boost, AWS Skill Builder. Use when the band shares a course URL, lecture, deck or PDF, or says "learn this", "study this course", "get the certificate".
---

# Course ingest (band protocol, 26 Nov 2026)

## 1. Read and hear everything
`.venv/bin/python scripts/tools/ingest.py <file-or-url> --out .claude/library/courses/<slug>/source.md`
- `.pptx` → each slide's text + speaker notes (python-pptx); `.pdf` → page text (PyMuPDF);
  `.md/.txt/.srt/.vtt` → as is; audio/video → transcript with [mm:ss] timestamps (faster-whisper).
- URLs go through yt-dlp only when downloading is allowed (the band's own uploads, a course that permits it); otherwise
  use the page's transcript/subtitles or read the portal with the Playwright/fetch MCP. Never bypass logins or paywalls.
- Slides as images: `ffmpeg -i lecture.mp4 -vf "select='gt(scene,0.4)'" -vsync vfr slides/%03d.png`, then read them.
- Long videos: run in the background (`run_in_background`); a free GPU node only once the band has set one up
  (`.claude/library/cloud-nodes.md`).

## 2. Turn it into skills and practice
For each module: `.claude/library/courses/<slug>/notes.md` (summary, glossary, key claims with timestamps/pages), a
skill `.claude/skills/<course>-<topic>/SKILL.md` (< 150 lines: the working procedure, not a transcript) when it
teaches a repeatable workflow, labs built and run here, and `exam.md` (questions + answers with sources).

## 3. Certificates
The assessment is the band's: open the official assessment URL for them and say what to submit. Never take an exam,
accept terms or submit on their behalf. Earned certificates go in `.claude/library/certificates/` (PDF + link).
