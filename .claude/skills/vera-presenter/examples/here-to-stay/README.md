# How "The hardest job" was made (1 January 2027), a pattern to copy
1. `lines.json`: words, pause after each line, expression. `vsay.py` makes three takes a line.
2. Transcribe every take, measure pitch movement and hiss, pick by ear-like numbers, then `join.py 0021000011010102 final.wav` (one digit per line = the take used). Result 59.2 s, likeness 0.88 (floor 0.80).
3. `run.sh`: lips only for the parts where she is on screen (47 of 59 seconds).
4. `build.py OUT --stand-in`: rehearse the edit with her old pictures BEFORE the slow lip job, then `build.py OUT` for the real one. It writes a clean master and a captioned copy.
Cutaways: text-free 24 fps shots of Mr. D.I.P. in the site project, `public/film/*.mp4`, placed on the words they prove. They hide every join, so her camera distance never changes.
