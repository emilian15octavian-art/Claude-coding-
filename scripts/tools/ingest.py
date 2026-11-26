#!/usr/bin/env python3
"""
📚 Ingest (course-ingest skill): turn a deck, PDF, audio/video file or a permitted video URL into a Markdown notebook
(source-cited text + transcript with timestamps) for study notes, skills and practice exams.
  .venv/bin/python scripts/tools/ingest.py <file-or-url> [--out .claude/library/courses/<slug>/source.md] [--model small]
- .pptx: every slide's text + speaker notes (python-pptx)
- .pdf: page text (PyMuPDF)
- audio/video file: transcript with timestamps (faster-whisper)
- URL: downloaded with yt-dlp ONLY when the band may (their own uploads, a course that allows download); otherwise
  use the page's own transcript/subtitles or the course portal.
"""
import argparse, os, subprocess, sys, tempfile

ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--out'); ap.add_argument('--model', default='small'); a = ap.parse_args()
lines = [f'# Source: {a.src}\n']

def transcribe(path):
    from faster_whisper import WhisperModel
    segs, info = WhisperModel(a.model, device='cpu', compute_type='int8').transcribe(path, vad_filter=True)
    lines.append(f'_Transcript ({info.language}, faster-whisper {a.model})_\n')
    for s in segs:
        m, sec = divmod(int(s.start), 60); lines.append(f'- [{m:02d}:{sec:02d}] {s.text.strip()}')

src = a.src
with tempfile.TemporaryDirectory() as td:
    if src.startswith(('http://', 'https://')):
        out = os.path.join(td, 'media.%(ext)s')
        try:  # one video only, capped size, time limit
            r = subprocess.run(['yt-dlp', '-q', '--no-playlist', '--max-filesize', '800M', '-f', 'bestaudio/best', '-o', out, src], timeout=1800)
        except FileNotFoundError:
            sys.exit('yt-dlp is missing: see SECURITY_AUDIT.md (audited row) and the tool-registry skill')
        except subprocess.TimeoutExpired:
            sys.exit('yt-dlp took longer than 30 minutes: stopped')
        if r.returncode: sys.exit(f'yt-dlp could not download (exit {r.returncode}): use the page transcript instead')
        src = next((os.path.join(td, f) for f in os.listdir(td) if f.startswith('media.')), None)
        if not src: sys.exit('nothing was downloaded (over 800 MB, or no audio/video found)')
    ext = os.path.splitext(src)[1].lower()
    if ext == '.pptx':
        from pptx import Presentation
        for n, slide in enumerate(Presentation(src).slides, 1):
            lines.append(f'\n## Slide {n}')
            for sh in slide.shapes:
                if sh.has_text_frame and sh.text_frame.text.strip(): lines.append(sh.text_frame.text.strip())
            if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip(): lines.append(f'> Notes: {slide.notes_slide.notes_text_frame.text.strip()}')
    elif ext == '.pdf':
        import pymupdf
        for n, page in enumerate(pymupdf.open(src), 1): lines.append(f'\n## Page {n}\n{page.get_text().strip()}')
    elif ext in ('.md', '.txt', '.html', '.srt', '.vtt'):
        lines.append(open(src, encoding='utf8', errors='ignore').read())
    elif ext in ('.mp3', '.wav', '.flac', '.m4a', '.ogg', '.mp4', '.mov', '.mkv', '.webm'):
        transcribe(src)
    else:
        sys.exit(f'unsupported file type {ext or "(none)"}: pptx, pdf, md/txt/srt/vtt, audio or video')

text = '\n'.join(lines) + '\n'
if a.out:
    os.makedirs(os.path.dirname(a.out) or '.', exist_ok=True); open(a.out, 'w', encoding='utf8').write(text); print(f'wrote {a.out} ({len(text)} chars)')
else:
    print(text)
