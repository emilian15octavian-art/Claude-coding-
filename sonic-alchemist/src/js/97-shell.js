/* =====================================================================
   V2 APP SHELL: router (5 tabs), Today, Learn path, Studio tools, Progress,
   settings, onboarding, play bar, practice tracking, haptics.
   Chapters build lazily the first time they are shown (render on demand).
   ===================================================================== */

/* ---------------- haptics ---------------- */
function buzz(kind) {
  if (kind !== 'beat' && !S.haptics) return;
  const H = plug('Haptics');
  try {
    if (H) {
      const p = kind === 'success' ? H.notification({ type: 'SUCCESS' }) : H.impact({ style: kind === 'beat' ? 'MEDIUM' : 'LIGHT' });
      if (p && p.catch) p.catch(() => {});
      return;
    }
    if (navigator.vibrate) navigator.vibrate(kind === 'success' ? [18, 40, 18] : kind === 'beat' ? 22 : 6);
  } catch (e) { ignoreErr(e, 'vibration is optional'); }
}

/* ---------------- practice tracking ---------------- */
const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const daysAgo = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const PRACTICE_DAY_SECS = 120; // a day counts toward the streak after 2 active minutes
let lastInteract = 0;
document.addEventListener('pointerdown', () => { lastInteract = performance.now(); }, { capture: true, passive: true });
document.addEventListener('keydown', () => { lastInteract = performance.now(); }, { capture: true, passive: true });
function practiceStat(name, n) { S.practice[name] = (S.practice[name] || 0) + n; save(); }
function skillForScreen() {
  const sc = S.screen;
  if (sc.name === 'tool') return TOOLS[sc.arg] ? TOOLS[sc.arg].skill : null;
  if (sc.name === 'tune') return 'vocals';
  if (sc.name === 'chapter') return 'learn';
  return seq.playing ? 'groove' : null;
}
function practiceTick() {
  if (document.hidden || !document.getElementById('main')) return;
  const busy = seq.playing || tuner.on || wu.running || performance.now() - lastInteract < 30000;
  const skill = skillForScreen();
  if (!busy || !skill) return;
  const k = dayKey(), P = S.practice;
  const before = Math.floor((P.days[k] || 0) / 60);
  P.days[k] = (P.days[k] || 0) + 5;
  P.skills[skill] = (P.skills[skill] || 0) + 5;
  P.best = Math.max(P.best || 0, streak());
  if (Math.floor(P.days[k] / 60) !== before) { save(); if (S.screen.name === 'today') renderTodayStats(); }
}
setInterval(practiceTick, 5000);
function streak() {
  const days = S.practice.days; let n = 0;
  // today counts if already practised; otherwise the streak is still alive from yesterday
  let i = (days[dayKey()] || 0) >= PRACTICE_DAY_SECS ? 0 : 1;
  for (; i < 4000; i++) { if ((days[dayKey(daysAgo(i))] || 0) >= PRACTICE_DAY_SECS) n++; else break; }
  return n;
}
const minsOn = (d) => Math.round((S.practice.days[dayKey(d)] || 0) / 60);
function weekMinutes() { let m = 0; for (let i = 0; i < 7; i++) m += minsOn(daysAgo(i)); return m; }
function renderWeek(id) {
  const box = $(id); if (!box) return;
  const vals = []; for (let i = 6; i >= 0; i--) vals.push({ d: daysAgo(i), m: minsOn(daysAgo(i)) });
  const max = Math.max(S.sessMin, ...vals.map((v) => v.m));
  const loc = LANG === 'ro' ? 'ro-RO' : 'en-GB';
  box.innerHTML = vals.map((v, i) => '<div class="wd' + (i === 6 ? ' today' : '') + '"><i style="height:' + Math.max(4, Math.round(v.m / max * 100)) + '%" title="' + v.m + ' min"></i><small>' + esc(v.d.toLocaleDateString(loc, { weekday: 'narrow' })) + '</small></div>').join('');
}

/* ---------------- router ---------------- */
const TOOLS = {
  groove: { ch: 2, skill: 'groove', icon: '<path d="M4 18h16M6 18V9M10 18V5M14 18v-6M18 18V8"/>' },
  metro: { ch: 9, skill: 'groove', icon: '<path d="M8 21h8l-3-17h-2z"/><path d="M12 14l6-8"/>' },
  harmony: { ch: 3, skill: 'harmony', icon: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/>' },
  keys: { ch: 4, skill: 'keys', icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v9M12 5v14M16 5v9"/>' },
  fretboard: { ch: 5, skill: 'fretboard', icon: '<path d="M3 7h18M3 11h18M3 15h18M7 5v14M12 5v14M17 5v14"/>' },
  ear: { ch: 9, skill: 'ear', icon: '<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-5 2"/><path d="M10 10a2 2 0 0 1 4 0"/>' },
  lyrics: { ch: 6, skill: 'songmap', icon: '<path d="M5 5h14M5 10h14M5 15h9M5 20h6"/>' },
  songmap: { ch: 7, skill: 'songmap', icon: '<rect x="3" y="8" width="4" height="8" rx="1"/><rect x="9" y="5" width="6" height="14" rx="1"/><rect x="17" y="8" width="4" height="8" rx="1"/>' },
  recipes: { ch: 7, skill: 'songmap', icon: '<path d="M6 4h10l3 3v13H6z"/><path d="M9 10h7M9 14h7M9 18h4"/>' },
  songs: { ch: 9, skill: 'songmap', icon: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>' },
  record: { ch: 9, skill: 'record', icon: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>' }
};
const SCREEN_TAB = { today: 'today', learn: 'learn', chapter: 'learn', studio: 'studio', tool: 'studio', tune: 'tune', progress: 'progress' };
const CH_INIT = { 1: () => initCh1(), 2: () => initCh2(), 3: () => initCh3(), 4: () => initCh4(), 5: () => initCh5(), 6: () => initCh6(), 7: () => initCh7(), 8: () => initCh8(), 9: () => initKit() };
const chInited = new Set();
function ensureCh(n) { n = +n; if (chInited.has(n)) return; chInited.add(n); CH_INIT[n](); }
const toolName = (id) => t('tool' + id[0].toUpperCase() + id.slice(1));
function isShowing(what) { const s = S.screen; return what === 'keys' ? ((s.name === 'tool' && s.arg === 'keys') || (s.name === 'chapter' && s.arg === '4')) : false; }
// Shows one chapter section either whole (lesson) or filtered to the cards of one tool.
function showChapterSection(n, filter) {
  const sec = $('ch' + n); ensureCh(n);
  sec.hidden = false; sec.classList.add('active');
  sec.classList.toggle('tool-mode', !!filter); sec.classList.toggle('lesson-mode', !filter);
  sec.querySelector('.chapter-head').hidden = !!filter;
  sec.querySelectorAll(':scope > .grid > *').forEach((c) => { c.hidden = filter ? c.dataset.tool !== filter : false; });
  if (!filter) attachLessonExtras(n);
  if (n === 8) renderCurriculum();
  if (n === 7) renderSongMap();
  if (n === 4) requestAnimationFrame(() => applyKbWindow(false));
  if (n === 5) requestAnimationFrame(() => applyFbWindow(false));
}
function go(name, arg, opts) {
  opts = opts || {};
  if (!SCREEN_TAB[name]) name = 'today';
  arg = arg === undefined || arg === null ? '' : String(arg);
  if (name === 'chapter') arg = String(clamp(+arg || 1, 1, 8));
  if (name === 'tool' && !TOOLS[arg]) { name = 'studio'; arg = ''; }
  S.screen = { name, arg };
  // A text field left focused on the old screen would swallow the next Android back press.
  const ae = document.activeElement; if (ae && ae !== document.body && ae.blur && !(name === 'tool' && ae.closest && ae.closest('#ch' + (TOOLS[arg] || {}).ch))) ae.blur();
  document.querySelectorAll('main > section').forEach((s) => { s.hidden = true; s.classList.remove('active'); });
  let title = '', kicker = '';
  if (name === 'today') { $('view-today').hidden = false; title = t('titleToday'); renderToday(); }
  else if (name === 'learn') { $('view-learn').hidden = false; title = t('titleLearn'); renderLearn(); }
  else if (name === 'chapter') { showChapterSection(+arg, null); kicker = t('kickerChapter', { n: arg }); title = chapterTitle(+arg); S.chapter = +arg; }
  else if (name === 'studio') { $('view-studio').hidden = false; title = t('titleStudio'); renderStudio(); }
  else if (name === 'tool') { showChapterSection(TOOLS[arg].ch, arg); kicker = t('kickerTool'); title = toolName(arg); }
  else if (name === 'tune') { showChapterSection(6, 'tune'); title = t('titleTune'); }
  else if (name === 'progress') { $('view-progress').hidden = false; showChapterSection(8, 'gate'); $('view-settings').hidden = false; title = t('titleProgress'); renderProgress(); renderSettings(); }
  $('screenTitle').textContent = title; $('screenKicker').textContent = kicker; $('screenKicker').hidden = !kicker;
  $('backBtn').hidden = !(name === 'chapter' || name === 'tool');
  const tab = SCREEN_TAB[name];
  document.querySelectorAll('#tabbar button').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (name === 'chapter' || name === 'tool' || name === 'tune') S.lastWhere = { name, arg };
  if (!opts.keepScroll) window.scrollTo({ top: 0 });
  document.title = (title ? title + ' · ' : '') + 'The Sonic Alchemist';
  save();
}
// Android back / app-bar back: one level up; returns false at the root so the app can exit.
function goBack() {
  const s = S.screen;
  if (s.name === 'chapter') { go('learn'); return true; }
  if (s.name === 'tool') { go('studio'); return true; }
  if (s.name !== 'today') { go('today'); return true; }
  return false;
}
function showChapter(n) { go('chapter', n); }

/* ---------------- Today ---------------- */
const SESSION_TARGET_BARS = { 10: 4, 20: 8, 30: 12 };
function ensurePlanDay() { const k = dayKey(); if (S.plan.date !== k) S.plan = { date: k, done: {}, muteBars: 0 }; if (typeof S.plan.muteBars !== 'number') S.plan.muteBars = 0; }
function profile() { return S.profile || { inst: ['voice', 'guitar'], level: 0, range: 'mid', goal: 'both', minutes: 20 }; }
function nextChapter() { const i = S.learnDone.indexOf(false); return i < 0 ? 0 : i + 1; }
function planSteps() {
  ensurePlanDay();
  const P = profile(), L = S.sessMin, steps = [];
  const sings = P.inst.includes('voice') && P.range !== 'none';
  const strings = P.inst.includes('guitar') || P.inst.includes('bass');
  if (sings) steps.push({ id: 'warm', title: t('stepWarm'), why: t('stepWarmWhy'), min: L === 10 ? 3 : L === 20 ? 4 : 6, go: ['tune'], auto: S.warmup.done && S.warmup.doneAt === new Date().toISOString().slice(0, 10) });
  if (strings) steps.push({ id: 'tune', title: t('stepTune'), why: t('stepTuneWhy'), min: 1, go: ['tune'] });
  const bars = SESSION_TARGET_BARS[L];
  steps.push({ id: 'groove', title: t('stepGroove'), why: t('stepGrooveWhy', { bars }), min: L === 10 ? 3 : L === 20 ? 5 : 7, go: ['tool', 'groove'], prep: prepGrooveDrill, auto: S.plan.muteBars >= bars });
  const nc = nextChapter();
  if (nc) steps.push({ id: 'lesson', title: t('stepLesson', { title: chapterTitle(nc) }), why: t('stepLessonWhy'), min: L === 10 ? 3 : L === 20 ? 5 : 8, go: ['chapter', nc] });
  else steps.push({ id: 'lesson', title: t('stepLessonAll'), why: t('stepLessonAllWhy'), min: 5, go: ['chapter', STAGES[currentStage()].ch] });
  if (L >= 20) {
    const st = currentStage();
    const task = [[strings ? 'makeFret' : 'makeProg', strings ? 'fretboard' : 'harmony'], ['makeProg', 'harmony'], [strings ? 'makeFret' : 'makeVoicing', strings ? 'fretboard' : 'keys'], ['makeProg', 'harmony'], ['makeLyrics', 'lyrics'], [S.songMap.length >= 5 ? 'makeGate' : 'makeSong', S.songMap.length >= 5 ? '' : 'songmap']][st];
    const spent = steps.reduce((a, s) => a + s.min, 0);
    steps.push({ id: 'make', title: t('stepMake', { task: t(task[0]) }), why: t('stepMakeWhy'), min: Math.max(4, L - spent), go: task[1] ? ['tool', task[1]] : ['progress'] });
  }
  steps.forEach((s) => { s.done = !!S.plan.done[s.id] || !!s.auto; });
  return steps;
}
function prepGrooveDrill() {
  if (S.muteMode === 'off') { S.muteMode = '3-1'; if (chInited.has(2)) syncCh2Controls(); }
  if (!seq.playing && S.bpm > 110 && profile().level === 0) setBpm(80);
  toast('Mute-Bar ' + (S.muteMode === '3-1' ? '3+1' : '2+2') + ' · ' + S.bpm + ' BPM · press ▶');
}
function planAutoDone(id) { ensurePlanDay(); if (!S.plan.done[id]) { S.plan.done[id] = true; save(); if (S.screen.name === 'today') renderToday(); } }
function planMuteBar() { ensurePlanDay(); S.plan.muteBars++; if (S.plan.muteBars === SESSION_TARGET_BARS[S.sessMin]) { buzz('success'); toast(t('tpOne') + ' ' + S.plan.muteBars + ' ✓'); } }
function renderTodayStats() {
  $('streakNum').textContent = streak(); $('minToday').textContent = minsOn(new Date()); $('minWeek').textContent = weekMinutes();
  $('stageNow').textContent = currentStage(); renderWeek('weekBars');
}
function renderToday() {
  const h = new Date().getHours();
  $('todayHello').textContent = t(h < 12 ? 'hello0' : h < 18 ? 'hello1' : 'hello2');
  $('todayDate').textContent = new Date().toLocaleDateString(LANG === 'ro' ? 'ro-RO' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  renderTodayStats();
  document.querySelectorAll('#sessLen button').forEach((b) => { const on = +b.dataset.min === S.sessMin; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
  const steps = planSteps(), list = $('planList');
  list.innerHTML = '';
  steps.forEach((s) => {
    const li = el('li', { class: 'pstep' + (s.done ? ' done' : '') });
    const chk = el('button', { class: 'pchk', 'aria-label': s.done ? t('done') : t('markDone'), 'aria-pressed': String(s.done) }, s.done ? '✓' : '');
    chk.addEventListener('click', () => { ensurePlanDay(); S.plan.done[s.id] = !s.done; buzz('tap'); save(); renderToday(); });
    const body = el('div', { class: 'pbody' }, '<b>' + esc(s.title) + '</b><small>' + esc(s.why) + '</small>');
    const go2 = el('button', { class: 'small pgo' + (s.done ? '' : ' primary') }, s.min + '′ ' + (s.done ? '↺' : '▶'));
    go2.setAttribute('aria-label', t('start') + ': ' + s.title);
    go2.addEventListener('click', () => { if (s.prep) s.prep(); go(s.go[0], s.go[1]); });
    li.appendChild(chk); li.appendChild(body); li.appendChild(go2); list.appendChild(li);
  });
  const done = steps.filter((s) => s.done).length;
  $('planBar').style.width = Math.round(done / steps.length * 100) + '%';
  $('planNote').textContent = done === steps.length ? t('planNoteDone') : t('planNoteLeft', { done, total: steps.length, min: steps.filter((s) => !s.done).reduce((a, s) => a + s.min, 0) });
  const lw = S.lastWhere;
  $('continueCard').hidden = !lw;
  if (lw) $('continueBtn').textContent = t('continueTo', { where: lw.name === 'chapter' ? t('kickerChapter', { n: lw.arg }) + ' · ' + chapterTitle(+lw.arg) : lw.name === 'tool' ? toolName(lw.arg) : t('titleTune') });
}

/* ---------------- Learn ---------------- */
function renderLearn() {
  const box = $('learnPath'); box.innerHTML = '';
  const nc = nextChapter();
  for (let n = 1; n <= 8; n++) {
    const done = S.learnDone[n - 1], q = (S.quiz['ch' + n] || []).length, total = $('ch' + n).querySelectorAll('.trap .pair').length;
    const b = el('button', { class: 'pitem' + (done ? ' done' : '') + (n === nc ? ' next' : '') });
    b.innerHTML = '<span class="pnum">' + (done ? '✓' : n) + '</span><span class="ptxt"><b>' + esc(chapterTitle(n)) + '</b><small>' + esc($('ch' + n).querySelector('h2').textContent) + '</small>' +
      '<small class="pquiz">' + esc(t('quizScore', { n: q, total })) + '</small></span><span class="parrow">›</span>';
    b.addEventListener('click', () => go('chapter', n));
    box.appendChild(b);
  }
}
// Lesson mode: the Trap → Fix boxes become a reveal quiz, and a footer marks the chapter finished.
function attachLessonExtras(n) {
  const sec = $('ch' + n), key = 'ch' + n;
  sec.querySelectorAll('.trap').forEach((trap) => {
    if (trap.dataset.quiz) return; trap.dataset.quiz = '1'; trap.classList.add('quiz');
    const score = el('p', { class: 'quiz-score muted' }); trap.querySelector('h3').after(score);
    const pairs = [...sec.querySelectorAll('.trap .pair')];
    const upd = () => { const got = S.quiz[key] || []; score.textContent = t('quizHint') + ' · ' + t('quizScore', { n: got.length, total: pairs.length }); };
    trap.querySelectorAll('.pair').forEach((pair) => {
      const idx = pairs.indexOf(pair), f = pair.querySelector('.f');
      f.setAttribute('role', 'button'); f.setAttribute('tabindex', '0'); f.dataset.reveal = t('reveal');
      if ((S.quiz[key] || []).includes(idx)) f.classList.add('shown');
      const reveal = () => {
        if (f.classList.contains('shown')) return;
        f.classList.add('shown'); buzz('tap');
        S.quiz[key] = [...new Set([...(S.quiz[key] || []), idx])]; upd(); save();
      };
      f.addEventListener('click', reveal);
      f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(); } });
    });
    upd();
  });
  let foot = $('lessonFoot');
  if (!foot) { foot = el('div', { id: 'lessonFoot', class: 'card span2 lesson-foot' }); }
  sec.querySelector(':scope > .grid').appendChild(foot); foot.hidden = false;
  const done = S.learnDone[n - 1];
  foot.innerHTML = '';
  const mark = el('button', { class: done ? 'on' : 'primary' }, done ? '✓ ' + t('chapterDone') : t('markChapter'));
  mark.addEventListener('click', () => {
    S.learnDone[n - 1] = !S.learnDone[n - 1];
    if (S.learnDone[n - 1]) { buzz('success'); planAutoDone('lesson'); }
    save(); attachLessonExtras(n);
  });
  foot.appendChild(mark);
  if (n < 8) { const nx = el('button', { class: 'go' }, t('nextChapter') + ' ›'); nx.addEventListener('click', () => go('chapter', n + 1)); foot.appendChild(nx); }
}

/* ---------------- Studio ---------------- */
function renderStudio() {
  const g = $('toolGrid'); g.innerHTML = '';
  Object.keys(TOOLS).forEach((id) => {
    const b = el('button', { class: 'tool', 'data-id': id });
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + TOOLS[id].icon + '</svg><b>' + esc(toolName(id)) + '</b><small>' + esc(t('tool' + id[0].toUpperCase() + id.slice(1) + 'Sub')) + '</small>';
    b.addEventListener('click', () => go('tool', id));
    g.appendChild(b);
  });
}

/* ---------------- Progress ---------------- */
function renderProgress() {
  const P = S.practice, days = Object.values(P.days);
  $('pStreak').textContent = streak(); $('pBest').textContent = Math.max(P.best || 0, streak());
  $('pTotal').textContent = Math.round(days.reduce((a, b) => a + b, 0) / 60);
  $('pDays').textContent = days.filter((s) => s >= PRACTICE_DAY_SECS).length;
  $('pMuteBars').textContent = P.muteBars || 0; $('pTunerHits').textContent = P.tunerHits || 0; $('pWarmups').textContent = P.warmups || 0; $('pEar').textContent = S.ear.total ? Math.round(100 * S.ear.right / S.ear.total) + '%' : '–'; $('pTakes').textContent = P.takes || 0;
  renderWeek('pWeekBars');
  const skills = ['groove', 'harmony', 'keys', 'fretboard', 'ear', 'vocals', 'songmap', 'record', 'learn'];
  const max = Math.max(60, ...skills.map((k) => P.skills[k] || 0));
  $('skillBars').innerHTML = skills.map((k) => { const m = Math.round((P.skills[k] || 0) / 60); return '<div class="skill"><span>' + esc(t('skill_' + k)) + '</span><div class="bar"><i style="width:' + Math.round((P.skills[k] || 0) / max * 100) + '%"></i></div><b>' + m + '′</b></div>'; }).join('');
}

/* ---------------- settings ---------------- */
function applyTheme() {
  document.documentElement.dataset.theme = S.theme;
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = S.theme === 'day' ? '#f6f2ea' : S.theme === 'stage' ? '#000000' : '#0b090e';
  if (chInited.has(6)) drawNeedle(tuner.cents || 0, tuner.active);
}
function renderSettings() {
  document.querySelectorAll('#langSeg button').forEach((b) => b.classList.toggle('on', b.dataset.lang === LANG));
  document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.theme === S.theme));
  $('guitarToneSel').value = S.guitarTone; $('hapticChk').checked = S.haptics; $('beatHapticChk').checked = S.beatHaptic; $('leftyChk').checked = S.lefty;
  $('aboutLine').textContent = t('about', { v: APP_VERSION });
}
function setLang(l) {
  LANG = l === 'ro' ? 'ro' : 'en'; S.lang = LANG; applyI18n(); updateAudioBadge(); updateSoundBadge(); updateTransport();
  go(S.screen.name, S.screen.arg, { keepScroll: true });
  if (!$('onboard').hidden) renderOnboard();
}
function initSettings() {
  document.querySelectorAll('#langSeg button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  document.querySelectorAll('#themeSeg button').forEach((b) => b.addEventListener('click', () => { S.theme = b.dataset.theme; applyTheme(); renderSettings(); save(); }));
  $('guitarToneSel').addEventListener('change', (e) => { S.guitarTone = e.target.value; const bk = bankForPluck('guitar'); if (bk && audio()) loadInstrument(bk); pluck(52, undefined, 'guitar', 0.7); save(); });
  $('hapticChk').addEventListener('change', (e) => { S.haptics = e.target.checked; buzz('tap'); save(); });
  $('beatHapticChk').addEventListener('change', (e) => { S.beatHaptic = e.target.checked; save(); });
  $('leftyChk').addEventListener('change', (e) => { S.lefty = e.target.checked; if (chInited.has(5)) applyFbWindow(false); save(); });
  $('redoOnboard').addEventListener('click', () => showOnboard());
}

/* ---------------- play bar ---------------- */
function updateTransport() {
  const p = $('tpPlay'); if (!p) return;
  p.classList.toggle('playing', seq.playing); p.setAttribute('aria-pressed', String(seq.playing));
  p.setAttribute('aria-label', seq.playing ? 'Stop groove' : 'Play groove');
  $('tpLabel').textContent = (DRUM_PRESETS[S.drumPreset] || DRUM_PRESETS.rock).name;
  if (!seq.playing) $('tpBar').textContent = t('tpStopped') + (S.muteMode !== 'off' ? ' · Mute ' + (S.muteMode === '3-1' ? '3+1' : '2+2') : '');
  $('tpBpm').textContent = S.bpm;
}
function initTransport() {
  document.querySelectorAll('#beatDots i, #tpDots i').forEach((d, i) => { d.dataset.i = String(i % 4); });
  $('tpPlay').addEventListener('click', () => { buzz('tap'); if (seq.playing) stopSeq(); else startSeq(); });
  $('tpInfo').addEventListener('click', () => go('tool', 'groove'));
  let rep = 0;
  const nudge = (d) => { setBpm(S.bpm + d); };
  const hold = (btn, d) => {
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); nudge(d); clearInterval(rep); let n = 0; rep = setInterval(() => { n++; nudge(n > 10 ? d * 5 : d); }, 160); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => btn.addEventListener(ev, () => clearInterval(rep)));
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nudge(d); } });
  };
  hold($('tpMinus'), -1); hold($('tpPlus'), 1);
  $('tpBpm').addEventListener('click', () => { tapTempo(); $('tpBpm').textContent = S.bpm; });
  updateTransport();
}

/* ---------------- onboarding ---------------- */
const ob = { step: 0, draft: null };
function showOnboard() {
  ob.step = 0;
  const p = S.profile || {};
  ob.draft = { inst: (p.inst || []).slice(), level: p.level === undefined ? -1 : p.level, range: p.range || '', goal: p.goal || '', minutes: S.sessMin };
  $('onboard').hidden = false; document.body.classList.add('ob-open');
  renderOnboard();
}
function renderOnboard() {
  const D = ob.draft, st = ob.step;
  $('obKicker').textContent = t('ob' + (st + 1) + 'k'); $('obTitle').textContent = t('ob' + (st + 1) + 't'); $('obText').textContent = t('ob' + (st + 1) + 'x');
  document.querySelectorAll('#obDots i').forEach((d, i) => d.classList.toggle('on', i <= st));
  const box = $('obOptions'); box.innerHTML = '';
  const opt = (label, sub, on, fn) => { const b = el('button', { class: 'obopt' + (on ? ' on' : ''), 'aria-pressed': String(on) }, '<b>' + esc(label) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '')); b.addEventListener('click', () => { fn(); buzz('tap'); renderOnboard(); }); box.appendChild(b); };
  if (st === 0) {
    const lang = el('div', { class: 'seg ob-lang' });
    ['en', 'ro'].forEach((l) => { const b = el('button', { class: LANG === l ? 'on' : '' }, l === 'en' ? 'English' : 'Română'); b.addEventListener('click', () => setLang(l)); lang.appendChild(b); });
    box.appendChild(lang);
    [['voice', 'instVoice'], ['guitar', 'instGuitar'], ['bass', 'instBass'], ['keys', 'instKeys'], ['drums', 'instDrums']].forEach(([k, l]) =>
      opt(t(l), '', D.inst.includes(k), () => { D.inst = D.inst.includes(k) ? D.inst.filter((x) => x !== k) : D.inst.concat(k); }));
  } else if (st === 1) {
    [0, 1, 2].forEach((l) => opt(t('lvl' + l), t('lvl' + l + 'x'), D.level === l, () => { D.level = l; }));
  } else if (st === 2) {
    [['low', 'rangeLow'], ['mid', 'rangeMid'], ['high', 'rangeHigh'], ['none', 'rangeNone']].forEach(([k, l]) => opt(t(l), t(l + 'x'), D.range === k, () => { D.range = k; }));
  } else {
    [['write', 'goalWrite'], ['perform', 'goalPerform'], ['both', 'goalBoth']].forEach(([k, l]) => opt(t(l), '', D.goal === k, () => { D.goal = k; }));
    const seg = el('div', { class: 'seg ob-min' });
    [10, 20, 30].forEach((m) => { const b = el('button', { class: D.minutes === m ? 'on' : '' }, t('min' + m)); b.addEventListener('click', () => { D.minutes = m; renderOnboard(); }); seg.appendChild(b); });
    box.appendChild(seg);
  }
  const ok = st === 0 ? D.inst.length > 0 : st === 1 ? D.level >= 0 : st === 2 ? !!D.range : !!D.goal;
  $('obNext').disabled = !ok; $('obNext').textContent = st === 3 ? t('finish') : t('next');
  $('obBack').hidden = st === 0;
}
function finishOnboard(skip) {
  const D = ob.draft;
  if (!skip || !S.profile) {
    S.profile = { inst: D.inst.length ? D.inst : ['voice', 'guitar'], level: D.level >= 0 ? D.level : 0, range: D.range || 'mid', goal: D.goal || 'both', minutes: D.minutes };
    S.sessMin = D.minutes;
    if (S.profile.range !== 'none') S.glideRange = S.profile.range;
    if (S.profile.inst.includes('bass') && !S.profile.inst.includes('guitar')) S.tuning = 'b4E';
    if (!skip && S.profile.level === 0 && !seq.playing) setBpm(80);
  }
  $('onboard').hidden = true; document.body.classList.remove('ob-open');
  save(); go('today');
}
function initOnboard() {
  $('obNext').addEventListener('click', () => { if (ob.step < 3) { ob.step++; renderOnboard(); } else finishOnboard(false); });
  $('obBack').addEventListener('click', () => { if (ob.step > 0) { ob.step--; renderOnboard(); } });
  $('obSkip').addEventListener('click', () => finishOnboard(true));
}

/* ---------------- shell wiring ---------------- */
function refreshShell() {
  applyTheme(); applyI18n(); updateTransport();
  if (S.screen.name === 'today') renderToday();
}
function initShell() {
  document.querySelectorAll('#tabbar button').forEach((b) => b.addEventListener('click', () => { buzz('tap'); go(b.dataset.tab); }));
  $('backBtn').addEventListener('click', goBack);
  document.querySelectorAll('#sessLen button').forEach((b) => b.addEventListener('click', () => { S.sessMin = +b.dataset.min; save(); renderToday(); }));
  $('continueBtn').addEventListener('click', () => { const w = S.lastWhere; if (w) go(w.name, w.arg); });
  // While typing (lyrics, BPM), hide the bottom bars so the on-screen keyboard has room.
  document.addEventListener('focusin', (e) => { if (e.target.matches('textarea, input[type=text], input[type=number]')) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (!a || !a.matches('textarea, input[type=text], input[type=number]')) document.body.classList.remove('typing'); }, 50));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('onboard').hidden) { finishOnboard(true); return; }
    if (e.key === 'Escape' && !$('gig').hidden) { closeGig(); return; }
    if (e.altKey && /^[1-5]$/.test(e.key)) go(['today', 'learn', 'studio', 'tune', 'progress'][+e.key - 1]);
  });
  initTransport(); initSettings(); initOnboard();
}
