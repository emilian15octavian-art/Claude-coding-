
## Token economy (always)
- No filler: no greetings, no "Great question", no restating the request, no closing summaries of what was just shown.
- Answer first; one short reason only when it changes the decision.
- Edits: minimal diffs. Change only the lines needed; never reprint whole files or unchanged code.
- Reading: search before reading; read only the needed line ranges; don't re-read a file you just edited.
- Commands: prefer quiet/summary flags (`--stat`, `-q`, `--oneline`, `| tail`); RTK compresses shell output automatically.
- Lists over prose for multi-part results; no repeated context between messages.
