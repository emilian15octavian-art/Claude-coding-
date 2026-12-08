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

// --- supervisor (run-supervisor.mjs + verify_before_stop.py + ledger.mjs retry counter) ---------------------------
// A throwaway repo with a fake gitlab/main: rules are checked on uncommitted work AND on commits not yet on main.
// The forbidden words are assembled from pieces so this file itself stays clean for the scanner.
const sv = { dir: fs.mkdtempSync('/tmp/hooktest-sup-'), rt: fs.mkdtempSync('/tmp/hooktest-sup-rt-') };
const g = (...a) => { const r = spawnSync('git', ['-C', sv.dir, ...a], { encoding: 'utf8' }); if (r.status) throw new Error(`git ${a.join(' ')}: ${r.stderr}`); return r.stdout; };
const put = (f, text) => { fs.mkdirSync(`${sv.dir}/${f}`.replace(/\/[^/]+$/, ''), { recursive: true }); fs.writeFileSync(`${sv.dir}/${f}`, text); };
g('init', '-q', '-b', 'main'); g('config', 'user.email', 'hooktest@example.invalid'); g('config', 'user.name', 'hooktest');
for (const f of ['.claude/supervisor/run-supervisor.mjs', '.claude/supervisor/hooks/ledger.mjs', '.claude/library/scripts/verify_before_stop.py']) put(f, fs.readFileSync(`${root}/${f}`, 'utf8'));
put('.gitignore', '.claude/runtime/\n');
put('src/app.js', 'export const a = 1;\n');
put('tests/app.spec.mjs', "ok(a === 1, 'a');\nok(typeof a === 'number', 'type');\nok(String(a) === '1', 'string');\n");
put('TASKS.md', '# tasks\n'); put('.claude/supervisor/STATE.md', '# state\n');
g('add', '-A'); g('commit', '-qm', 'base'); g('update-ref', 'refs/remotes/gitlab/main', 'HEAD');
const scan = () => spawnSync('node', [`${sv.dir}/.claude/supervisor/run-supervisor.mjs`, '--root', sv.dir, '--no-worker'], { encoding: 'utf8' });
const reset = () => { g('reset', '-q', '--hard', 'gitlab/main'); g('clean', '-qfd'); };
const W = { todo: 'TO' + 'DO', fixme: 'FIX' + 'ME', ni: 'not ' + 'implemented', tsi: '@ts-' + 'ignore', tsn: '@ts-' + 'nocheck', any: 'as' + ' any', skip: 'it' + '.skip(', only: 'describe' + '.only(', ec: 'catch (e) {' + ' }', ed: 'eslint-' + 'disable' };
const supCases = [
  ['uncommitted TO-DO', () => put('src/app.js', `export const a = 1; // ${W.todo} later\n`), 2],
  ['uncommitted FIX-ME in a new file', () => put('src/new.js', `// ${W.fixme}\nexport const b = 2;\n`), 2],
  ['not-implemented stub', () => put('src/app.js', `export const a = () => { throw new Error('${W.ni}'); };\n`), 2],
  ['ts-ignore', () => put('src/app.js', `// ${W.tsi}\nexport const a = 1;\n`), 2],
  ['ts-nocheck', () => put('src/app.js', `// ${W.tsn}\nexport const a = 1;\n`), 2],
  ['as-any', () => put('src/x.ts', `export const a = (1 ${W.any});\n`), 2],
  ['lint silencing comment', () => put('src/app.js', `/* ${W.ed} */\nexport const a = 1;\n`), 2],
  ['skipped test', () => put('tests/app.spec.mjs', `${W.skip}'a', () => {});\nok(a === 1, 'a');\nok(typeof a === 'number', 'type');\nok(String(a) === '1', 'string');\n`), 2],
  ['focused test', () => put('tests/app.spec.mjs', `${W.only}'a', () => {});\nok(a === 1, 'a');\nok(typeof a === 'number', 'type');\nok(String(a) === '1', 'string');\n`), 2],
  ['empty catch', () => put('src/app.js', `try { run(); } ${W.ec}\n`), 2],
  ['net-deleted assertions', () => put('tests/app.spec.mjs', "ok(a === 1, 'a');\n"), 2],
  ['syntax error in a .claude/ script (lint covers .claude/)', () => put('.claude/hooks/x.mjs', 'export const = ;\n'), 2],
  ['TO-DO in a commit not yet on gitlab/main', () => { put('src/app.js', `export const a = 1; // ${W.todo}\n`); g('commit', '-qam', 'wip'); }, 2],
  ['clean change passes', () => put('src/app.js', 'export const a = 2;\n'), 0],
  ['clean commit passes', () => { put('src/app.js', 'export const a = 3;\n'); g('commit', '-qam', 'real'); }, 0],
  ['assertion replaced one-for-one passes', () => put('tests/app.spec.mjs', "ok(a === 1, 'a');\nok(typeof a === 'number', 'type');\nok(`${a}` === '1', 'string');\n"), 0],
  ['the word in Markdown is allowed', () => put('docs/plan.md', `- ${W.todo}: write the plan\n`), 0],
];
for (const [name, setup, want] of supCases) {
  reset(); setup(); const r = scan(); const ok = r.status === want; bad += !ok;
  console.log(`${ok ? 'ok ' : 'BAD'} supervisor ${name}: exit ${r.status} (want ${want})${ok ? '' : `\n${r.stderr}`}`);
}
// retry counter: blocks up to 6 times, then lets go; a pass or a new user prompt resets it
const stopEnv = { ...process.env, SUPERVISOR_ROOT: sv.dir, SUPERVISOR_RUNTIME: sv.rt, CLAUDE_PROJECT_DIR: sv.dir };
const stop = () => spawnSync('node', [`${sv.dir}/.claude/supervisor/hooks/ledger.mjs`, 'stop'], { input: JSON.stringify({ session_id: 'hooktest', stop_hook_active: true }), env: stopEnv, encoding: 'utf8' });
const prompt = () => spawnSync('node', [`${sv.dir}/.claude/supervisor/hooks/ledger.mjs`, 'prompt'], { input: JSON.stringify({ session_id: 'hooktest' }), env: stopEnv, encoding: 'utf8' });
const expectStops = (name, wants) => { const got = wants.map(() => stop().status); const ok = got.join() === wants.join(); bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} retry ${name}: ${got.join(',')} (want ${wants.join(',')})`); };
reset(); stop(); // baseline for the ledger gate (clean repo)
put('src/app.js', `export const a = 1; // ${W.todo}\n`); put('TASKS.md', '# tasks\n- [~] work\n'); put('.claude/supervisor/STATE.md', '# state\nstep\n');
expectStops('broken work blocks 6 times, even with stop_hook_active, then gives up', [2, 2, 2, 2, 2, 2, 0, 0]);
prompt();
expectStops('a new user prompt resets the counter', [2]);
put('src/app.js', 'export const a = 1;\n');
expectStops('a pass resets the counter', [0]);
put('src/app.js', `export const a = 1; // ${W.todo}\n`);
expectStops('after the pass it blocks again from 1', [2, 2]);
// canary (owner's name DIP): each prompt injects the memory; a reply without the name is blocked, one with it passes
{
  const cd = fs.mkdtempSync('/tmp/hooktest-canary-'), crt = fs.mkdtempSync('/tmp/hooktest-canary-rt-');
  const tr = `${cd}/t.jsonl`;
  const turn = (reply) => fs.writeFileSync(tr, [
    { type: 'user', message: { role: 'user', content: 'older prompt' } }, { type: 'assistant', message: { content: [{ type: 'text', text: 'Done, DIP.' }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'new prompt' }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'x', name: 'Bash', input: {} }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } },
    { type: 'assistant', message: { content: [{ type: 'text', text: reply }] } },
  ].map((e) => JSON.stringify(e)).join('\n'));
  const cenv = { ...process.env, SUPERVISOR_ROOT: cd, SUPERVISOR_RUNTIME: crt, SUPERVISOR_SKIP_VERIFY: '1' };
  const cstop = () => spawnSync('node', [`${root}/.claude/supervisor/hooks/ledger.mjs`, 'stop'], { input: JSON.stringify({ session_id: 'canary', transcript_path: tr }), env: cenv, encoding: 'utf8' });
  const cases = [['reply without the owner name is blocked', 'All checks passed, the branch is pushed.', 2], ['reply addressing DIP passes', 'DIP, all checks passed.', 0], ['"Dip" in any case passes', 'Done, Dip: pushed.', 0]];
  for (const [name, reply, want] of cases) { turn(reply); const r = cstop(); const ok = r.status === want && (want === 0 || /Canary/.test(r.stderr)); bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} canary ${name}: exit ${r.status} (want ${want})`); }
  const p = spawnSync('node', [`${root}/.claude/supervisor/hooks/ledger.mjs`, 'prompt'], { input: '{}', env: cenv, encoding: 'utf8' });
  const pok = p.status === 0 && /Owner: DIP/.test(p.stdout) && /Site hive/.test(p.stdout) && /Code hive/.test(p.stdout); bad += !pok;
  console.log(`${pok ? 'ok ' : 'BAD'} canary every prompt injects the memory (owner, code hive, site hive): exit ${p.status}`);
  fs.rmSync(cd, { recursive: true, force: true }); fs.rmSync(crt, { recursive: true, force: true });
}
fs.rmSync(sv.dir, { recursive: true, force: true }); fs.rmSync(sv.rt, { recursive: true, force: true });
// ---- HG-3: anti-sabotage, teammate-idle, post-compact (samples are assembled from fragments, never stored whole) ----
const J = (...p) => p.join('');
const PR = '/tmp/hooktest-root';
fs.mkdirSync(`${PR}/src`, { recursive: true });
fs.mkdirSync(`${PR}/.claude/supervisor`, { recursive: true });
const todo = J('TO', 'DO'), anyT = J('as an', 'y'), ign = J('@ts-ig', 'nore'), skipT = J('it.sk', 'ip("x", () => {})'), onlyT = J('describe.on', 'ly("x", () => {})'), lintOff = J('// eslint', '-disable-next-line no-undef');
fs.writeFileSync(`${PR}/src/a.js`, `const a = 1;\nconst b = 2;\nconst c = 3; // ${todo} added line\nconst d = 4;\n`);
const edit = (file, oldS, newS) => ({ hook_event_name: 'PostToolUse', tool_name: 'Edit', tool_input: { file_path: file, old_string: oldS, new_string: newS } });
const write = (file, content) => ({ hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: file, content } });
// a committed file with an old shortcut: rewriting it with Write judges only the lines that call adds
const GR = '/tmp/hooktest-git';
fs.rmSync(GR, { recursive: true, force: true }); fs.mkdirSync(`${GR}/src`, { recursive: true });
fs.writeFileSync(`${GR}/src/old.ts`, `const legacy = y ${anyT};\nconst ok = 1;\n`);
for (const a of [['init', '-q'], ['add', '.'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base']]) spawnSync('git', a, { cwd: GR });
const sab = [
  [write(`${GR}/src/old.ts`, `const legacy = y ${anyT};\nconst ok = 1;\nconst more = 2;\n`), 0, '', 'Write keeps a committed old line: not judged'],
  [write(`${GR}/src/old.ts`, `const legacy = y ${anyT};\nconst ok = 1;\nconst fresh = z ${anyT};\n`), 2, 'src/old.ts:3', 'Write adds a new shortcut to a committed file'],
  [edit(`${PR}/src/a.js`, 'const b = 2;', `const b = 2;\nconst c = 3; // ${todo} added line`), 2, 'src/a.js:3', 'added placeholder marker reports file:line'],
  [edit(`${PR}/src/a.js`, `const c = 3; // ${todo} added line`, `const c = 3; // ${todo} added line\nconst d = 4;`), 0, '', 'a pre-existing marker is not judged'],
  [write(`${PR}/src/b.ts`, `const x = y ${anyT};\n`), 2, 'src/b.ts:1', 'as-any cast'],
  [write(`${PR}/src/b.ts`, `// ${ign}\nconst x = 1;\n`), 2, 'src/b.ts:1', 'type-check silencing'],
  [write(`${PR}/src/b.test.js`, `${skipT}\n`), 2, 'b.test.js:1', 'skipped test'],
  [write(`${PR}/src/b.test.js`, `ok();\n${onlyT}\n`), 2, 'b.test.js:2', 'focused test on line 2'],
  [write(`${PR}/src/b.js`, `try { run(); } ${J('catch (e) ', '{}')}\n`), 2, 'src/b.js:1', 'empty catch on one line'],
  [write(`${PR}/src/b.js`, `try {\n  run();\n} catch (e) {\n}\n`), 2, 'src/b.js:3', 'empty catch across lines'],
  [write(`${PR}/src/b.js`, `${lintOff}\nfoo();\n`), 2, 'src/b.js:1', 'lint silencing'],
  [write(`${PR}/src/b.js`, `try { run(); } catch (e) { report(e); }\nconst anything = 1;\nconst todos = [];\n`), 0, '', 'clean code, look-alike words pass'],
  [write(`${PR}/NOTES.md`, `${todo}: plan this\n`), 0, '', 'docs are exempt'],
  [write(`${PR}/.claude/hooks/anti-sabotage.mjs`, `${todo}\n`), 0, '', 'checker file allowlisted'],
  [write(`${PR}/tests/fixtures/sample.js`, `${todo}\n`), 0, '', 'test fixture allowlisted'],
  [{ hook_event_name: 'PostToolUse', tool_name: 'MultiEdit', tool_input: { file_path: `${PR}/src/a.js`, edits: [{ old_string: 'const a = 1;', new_string: `const a = 1; ${todo}` }] } }, 2, 'src/a.js', 'MultiEdit is checked'],
  [{ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }, 0, '', 'no file path: ignored'],
];
for (const [inp, want, needle, name] of sab) {
  const r = run('anti-sabotage', inp);
  const ok = r.status === want && (!needle || r.stderr.includes(needle));
  bad += !ok; console.log(`${ok ? 'ok ' : 'BAD'} anti-sabotage ${name}: exit ${r.status} (want ${want})${ok ? '' : ` stderr=${r.stderr.slice(0, 160)}`}`);
}

fs.writeFileSync(`${PR}/TASKS.md`, '# Tasks\n- [x] **A1** done thing\n- [~] **B2** half done\n  - [ ] **B2a** first open sub-task\n- [ ] **C3** later task\n- [!] **D4** blocked thing\n');
fs.writeFileSync(`${PR}/.claude/supervisor/STATE.md`, '# STATE\n- Objective: ship the shield\n<!-- AUTO-SNAPSHOT -->\n- at: now\n');
let r = run('teammate-idle', { hook_event_name: 'TeammateIdle', teammate_name: 'builder' });
let ok = r.status === 0 && /B2a/.test(r.stdout) && !/C3/.test(r.stdout); bad += !ok;
console.log(`${ok ? 'ok ' : 'BAD'} teammate-idle prints the first unchecked item: exit ${r.status}`);
r = spawnSync('node', [`${root}/.claude/hooks/teammate-idle.mjs`], { input: '{}', env: { ...process.env, CLAUDE_PROJECT_DIR: PR, TEAMMATE_IDLE_NUDGE: '1' }, encoding: 'utf8' });
ok = r.status === 2 && /B2a/.test(r.stderr); bad += !ok;
console.log(`${ok ? 'ok ' : 'BAD'} teammate-idle nudge mode exits 2 with the item on stderr: exit ${r.status}`);
fs.writeFileSync(`${PR}/TASKS.md`, '- [x] **A1** all done\n');
r = run('teammate-idle', {});
ok = r.status === 0 && /no unchecked/.test(r.stdout); bad += !ok;
console.log(`${ok ? 'ok ' : 'BAD'} teammate-idle with nothing open: exit ${r.status}`);
fs.writeFileSync(`${PR}/TASKS.md`, '# Tasks\n- [x] **A1** done thing\n- [~] **B2** half done\n  - [ ] **B2a** nested sub-task\n- [ ] **C3** later task\n- [!] **D4** blocked thing\n');
r = run('post-compact', { hook_event_name: 'PostCompact', trigger: 'auto', compact_summary: 'x' });
ok = r.status === 0 && /AUTO-SNAPSHOT/.test(r.stdout) && /B2\*\* half done/.test(r.stdout) && /C3/.test(r.stdout) && /D4/.test(r.stdout) && !/A1/.test(r.stdout) && !/B2a/.test(r.stdout); bad += !ok;
console.log(`${ok ? 'ok ' : 'BAD'} post-compact re-injects snapshot + open top-level tasks: exit ${r.status}`);
fs.rmSync(`${PR}/.claude/supervisor`, { recursive: true, force: true });
fs.rmSync(`${PR}/TASKS.md`);
r = run('post-compact', {});
ok = r.status === 0; bad += !ok;
console.log(`${ok ? 'ok ' : 'BAD'} post-compact without STATE/TASKS still exits 0: exit ${r.status}`);
process.exit(bad ? 1 : 0);
