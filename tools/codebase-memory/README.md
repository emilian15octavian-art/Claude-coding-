# codebase-memory-mcp (code memory)

[DeusData/codebase-memory-mcp](https://github.com/DeusData/codebase-memory-mcp), MIT, pinned **v0.13.0**. Added 24 Dec 2026 (DIP's link).
Install: `node pc-brain/brain.mjs tools` (downloads the release for this computer, checks its SHA-256 against `pc-brain/codebase-memory.json`).

## Use
```bash
codebase-memory-mcp cli index_repository '{"repo_path":"/path/to/project"}'
codebase-memory-mcp cli trace_path '{"function_name":"deskAdd","project":"<name>"}'   # tool names: codebase-memory-mcp cli --help
```
Good for: who calls this function, what breaks if I change it. Not good for "why" or "when" questions: use plain search there.

## Checked
- Local only. One update check goes to api.github.com; no telemetry by its own SECURITY.md. Signed releases. One main maintainer.
- We don't use its `install` command: it writes hooks and settings into every agent. `brain.mjs link` adds just the tool.
- It starts a small background process while in use. Windows Defender can raise a false alarm.

## Side by side with graphify 0.9.133 (site code, 24 Dec)
| | codebase-memory | graphify |
|---|---|---|
| Build the map | 6.6 s | 11.8 s |
| "Who calls deskAdd" (truth: 8 to 9 files) | 18 callers across the worker files | 1 file |
| "When does a queued post really go out" | weak | weak |

Result: use codebase-memory for "who calls X". graphify stays next to it (relayed by the site session, 24 Dec).
