// Tests for the guard and cooldown hooks (false alarms of 26 Nov 2026 + real cases). Run: node .claude/hooks/test-hooks.mjs (deterministic, no AI)
import { spawnSync } from 'node:child_process';
const root = process.argv[2] || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const run = (hook, input) => spawnSync('node', [`${root}/.claude/hooks/${hook}.mjs`], { input: JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: '/tmp/hooktest-root' }, encoding: 'utf8' });
import fs from 'node:fs';
fs.mkdirSync('/tmp/hooktest-root/.claude/runtime', { recursive: true });
fs.copyFileSync(`${root}/SECURITY_AUDIT.md`, '/tmp/hooktest-root/SECURITY_AUDIT.md');
const I = (c) => ['pip', 'install', c].join(' '); const N = (c) => ['npm', 'install', c].join(' ');
const guard = [
  [`python3 - <<'EOF'\nrow = "set up on demand (${I('manim')})"\nEOF`, 0, 'heredoc note'],
  [I('evilpkg-zz'), 2, 'unapproved pip'],
  [`cd x && ${N('leftpad-zz')}`, 2, 'after &&'],
  [`sudo ${I('evilpkg-zz')}`, 2, 'sudo'],
  [`python3 -m ${I('evilpkg-zz')}`, 2, 'python -m pip'],
  [I('librosa'), 0, 'approved'],
  [`echo later: ${I('evilpkg-zz')}`, 0, 'prose in echo'],
];
let bad = 0;
for (const [cmd, want, name] of guard) { const r = run('guard', { tool_name: 'Bash', tool_input: { command: cmd } }); const ok = r.status === want; bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} guard ${name}: exit ${r.status} (want ${want})`); }
const cool = [
  [{ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: 'curl: (22) The requested URL returned error: 403 Failed to get latest version (GitHub API may be rate-limited)' }, false, '403 note'],
  [{ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error: 'HTTP 429 Too Many Requests retry-after: 1' }, true, 'real 429'],
  [{ hook_event_name: 'StopFailure', error: 'rate_limit_error: request tokens exceeded your rate limit' }, true, 'API rate_limit_error'],
];
for (const [inp, want, name] of cool) { const r = run('cooldown', inp); const got = /Cooldown/.test(r.stdout); const ok = got === want; bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} cooldown ${name}: ${got ? 'cooldown' : 'none'}`); }
process.exit(bad ? 1 : 0);
