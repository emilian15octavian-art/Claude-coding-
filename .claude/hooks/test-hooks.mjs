// Tests for the guard and cooldown hooks (false alarms of 26 Nov 2026 + real cases). Run: node .claude/hooks/test-hooks.mjs (deterministic, no AI)
import { spawnSync } from 'node:child_process';
const root = process.argv[2] || new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const run = (hook, input) => spawnSync('node', [`${root}/.claude/hooks/${hook}.mjs`], { input: JSON.stringify(input), env: { ...process.env, CLAUDE_PROJECT_DIR: '/tmp/hooktest-root' }, encoding: 'utf8' });
import fs from 'node:fs';
fs.mkdirSync('/tmp/hooktest-root/.claude/runtime', { recursive: true });
fs.copyFileSync(`${root}/SECURITY_AUDIT.md`, '/tmp/hooktest-root/SECURITY_AUDIT.md');
fs.copyFileSync(`${root}/package.json`, '/tmp/hooktest-root/package.json');
fs.copyFileSync(`${root}/package-lock.json`, '/tmp/hooktest-root/package-lock.json');
const I = (c) => ['pip', 'install', c].join(' '); const N = (c) => ['npm', 'install', c].join(' ');
const U = (c) => ['uv', 'pip', 'install', c].join(' '), T = (c) => ['uv', 'tool', 'install', c].join(' ');
const guard = [
  [`cat > notes.md <<'EOF'\nrow = "set up on demand (${I('manim')})"\nEOF`, 0, 'heredoc note written to a file'],
  [`python3 - <<'EOF'\nimport subprocess\nsubprocess.run("${I('evilpkg-zz')}", shell=True)\nEOF`, 2, 'heredoc run by python'],
  [`bash <<EOF\n${I('evilpkg-zz')}\nEOF`, 2, 'heredoc run by bash'],
  [`cat <<< x\n${I('evilpkg-zz')}\nx`, 2, 'here-string does not hide the next lines'],
  [I('evilpkg-zz'), 2, 'unapproved pip'],
  [`cd x && ${N('leftpad-zz')}`, 2, 'after &&'],
  [`sudo ${I('evilpkg-zz')}`, 2, 'sudo'],
  [`sudo -H ${I('evilpkg-zz')}`, 2, 'sudo -H'],
  [`env FOO=1 ${I('evilpkg-zz')}`, 2, 'env prefix'],
  [`time ${I('evilpkg-zz')}`, 2, 'time prefix'],
  [`.venv/bin/${I('evilpkg-zz')}`, 2, '.venv/bin/pip'],
  [`/usr/bin/python3 -m ${I('evilpkg-zz')}`, 2, 'python -m pip with a path'],
  [`bash -c '${I('evilpkg-zz')}'`, 2, 'bash -c quoted'],
  ['`' + I('evilpkg-zz') + '`', 2, 'backticks'],
  [`echo $(${I('evilpkg-zz')})`, 2, 'command substitution'],
  [U('evilpkg-zz'), 2, 'uv pip install'],
  [T('evilpkg-zz'), 2, 'uv tool install'],
  [`uvx evilpkg-zz --help`, 2, 'uvx unknown package'],
  [`npx -y evilpkg-zz`, 2, 'npx unknown package'],
  [`echo evilpkg-zz | xargs ${['pip', 'install'].join(' ')}`, 2, 'xargs install'],
  [`${I('')}"evilpkg-zz"`, 2, 'quoted package'],
  [`${I('')}'evilpkg-zz>=1'`, 2, 'quoted package with version'],
  [`${N('')}"evilpkg-zz"`, 2, 'quoted npm package'],
  [`cat <<EOF | bash\n${I('evilpkg-zz')}\nEOF`, 2, 'heredoc piped into bash'],
  [`cat <<EOF | sh -s\n${['npm', 'i'].join(' ')} evilpkg-zz\nEOF`, 2, 'heredoc piped into sh'],
  [`${['pipx', 'install'].join(' ')} evilpkg-zz`, 2, 'pipx'],
  [`${['npm', 'exec'].join(' ')} evilpkg-zz`, 2, 'npm exec'],
  [`${['pnpm', 'dlx'].join(' ')} evilpkg-zz`, 2, 'pnpm dlx'],
  [`${['yarn', 'dlx'].join(' ')} evilpkg-zz`, 2, 'yarn dlx'],
  [`bunx evilpkg-zz`, 2, 'bunx'],
  [`${['yarn', 'global', 'add'].join(' ')} evilpkg-zz`, 2, 'yarn global add'],
  [`npx --package=evilpkg-zz eslint`, 2, 'npx --package'],
  [`uvx --from evilpkg-zz mcp-server-fetch`, 2, 'uvx --from'],
  [`pip \\\n  install evilpkg-zz`, 2, 'line continuation bypass'],
  [`${I('librosa')} \\\n  numpy`, 0, 'line continuation of approved packages'],
  [`grep -n "${I('')}" README.md`, 0, 'grep for install docs'],
  [`rg "${N('')}x" docs/`, 0, 'rg for npm docs'],
  [`python3 -m${I('evilpkg-zz')}`.replace('-m pip', '-mpip'), 2, '-mpip'],
  [`${['npm', 'in'].join(' ')} evilpkg-zz`, 2, 'npm in'],
  [`${['npm', 'isntall'].join(' ')} evilpkg-zz`, 2, 'npm isntall'],
  [`${['npm', 'x'].join(' ')} evilpkg-zz`, 2, 'npm x'],
  [`pnpx evilpkg-zz`, 2, 'pnpx'],
  [`${['uv', 'add'].join(' ')} evilpkg-zz`, 2, 'uv add'],
  [`uv run --with evilpkg-zz s.py`, 2, 'uv run --with'],
  [`perl <<EOF\nsystem("${I('evilpkg-zz')}")\nEOF`, 2, 'perl heredoc'],
  [I('the'), 2, 'common word is not an approved package'],
  [`${['npm', 'i'].join(' ')} fetch`, 2, 'common word (npm)'],
  [`npx eslint@9.0.0-evil .`, 2, 'versioned npx of a dependency'],
  [`${N('/tmp/evilpkg-zz.tgz')}`, 2, 'tarball outside the repo'],
  [`${N('./vendor/local-pkg.tgz')}`, 0, 'tarball inside the repo'],
  [I('librosa'), 0, 'approved pip'],
  [U('python-pptx opencv-python-headless'), 0, 'approved uv pip'],
  [T('graphifyy'), 0, 'approved uv tool'],
  [`uvx mcp-server-fetch`, 0, 'approved uvx'],
  [`npx eslint worker/x.js`, 0, 'npx of a package.json dependency'],
  [`npx --no-install eslint --quiet a.js`, 0, 'npx flags + dependency'],
];
let bad = 0;
for (const [cmd, want, name] of guard) { const r = run('guard', { tool_name: 'Bash', tool_input: { command: cmd } }); const ok = r.status === want; bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} guard ${name}: exit ${r.status} (want ${want})`); }
const fail = (error) => ({ hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', error });
const cool = [
  [fail('curl: (22) The requested URL returned error: 403 Failed to get latest version (GitHub API may be rate-limited)'), false, '403 note'],
  [fail('HTTP 429 Too Many Requests retry-after: 1'), true, 'real 429'],
  [{ hook_event_name: 'StopFailure', error: 'rate_limit_error: request tokens exceeded your rate limit' }, true, 'API rate_limit_error'],
  [fail('You are being rate limited'), true, 'being rate limited'],
  [fail('rate limit: try again in 20s'), true, 'rate limit: try again'],
  [fail('429 rate-limited'), true, '429 rate-limited'],
  [fail('RESOURCE_EXHAUSTED rate limited'), true, 'RESOURCE_EXHAUSTED'],
  [fail('Request was rate-limited'), true, 'request was rate-limited'],
];
for (const [inp, want, name] of cool) { const r = run('cooldown', inp); const got = /Cooldown/.test(r.stdout); const ok = got === want; bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} cooldown ${name}: ${got ? 'cooldown' : 'none'}`); }
process.exit(bad ? 1 : 0);
