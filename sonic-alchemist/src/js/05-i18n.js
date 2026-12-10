/* =====================================================================
   Interface strings (English + Romanian). Lesson text stays English in v2.0.
   t(key, vars) returns the string for the active language; {name} is replaced from vars.
   Elements with data-i18n="key" are refreshed by applyI18n().
   ===================================================================== */
const I18N = {
  en: {
    tabToday: 'Today', tabLearn: 'Learn', tabStudio: 'Studio', tabTune: 'Tune', tabProgress: 'Progress',
    titleToday: 'Today', titleLearn: 'Learn', titleStudio: 'Studio', titleTune: 'Tune & Warm Up', titleProgress: 'Progress',
    kickerChapter: 'Chapter {n}', kickerTool: 'Studio',
    hello0: 'Good morning', hello1: 'Good afternoon', hello2: 'Good evening',
    helloSub: 'Ready to practise?',
    streakDays: 'day streak', minToday: 'min today', minWeek: 'min this week', stageNow: 'current stage',
    todayPlan: "Today's session", continueTitle: 'Pick up where you left off', continueTo: 'Continue: {where}',
    planNoteDone: 'Session complete. Great work: come back tomorrow to keep the streak.',
    planNoteLeft: '{done} of {total} steps done · about {min} minutes',
    start: 'Start', done: 'Done', markDone: 'Mark done',
    stepWarm: 'Vocal warm-up', stepWarmWhy: 'Lip trills and humming first: zero strain before you sing.',
    stepTune: 'Tune your instrument', stepTuneWhy: 'Every string in tune before you play a note.',
    stepGroove: 'Mute-Bar groove drill', stepGrooveWhy: 'Play along, keep counting through the silent bars, land on Beat 1. Target: {bars} silent bars.',
    stepLesson: 'Lesson: {title}', stepLessonWhy: 'Read the chapter, try each demo, then take the Trap → Fix quiz.',
    stepLessonAll: 'Review a chapter', stepLessonAllWhy: 'All chapters done. Revisit the one for your current stage.',
    stepMake: 'Make: {task}', stepMakeWhy: 'Turn what you learned into music today.',
    makeProg: 'build a 4-chord progression', makeVoicing: 'voice your progression on the keys', makeFret: 'find the roots on the fretboard',
    makeLyrics: 'write 4 lines and check the vowels', makeSong: 'map a full song', makeGate: 'run the readiness gate',
    learnIntro: 'Eight chapters, in the order a master teacher uses. Each chapter ends with a Trap → Fix quiz. Tick a chapter when you finish it.',
    studioIntro: 'Every tool full-screen. The play bar at the bottom keeps the groove running while you switch tools.',
    chapterDone: 'Chapter finished', markChapter: 'Mark chapter as finished', nextChapter: 'Next chapter', quizHint: 'Tap a fix to reveal it',
    quizScore: '{n} of {total} fixes revealed', reveal: 'Tap to reveal the fix',
    toolGroove: 'Groove', toolGrooveSub: 'Drum sequencer · mute-bar trainer',
    toolHarmony: 'Harmony', toolHarmonySub: 'Scales · chord deck · progressions',
    toolKeys: 'Keys', toolKeysSub: 'Keyboard · voicings · anti-mud',
    toolFretboard: 'Fretboard', toolFretboardSub: 'Guitar & bass · every tuning',
    toolLyrics: 'Lyrics', toolLyricsSub: 'Syllables · high-note vowels',
    toolSongmap: 'Song Map', toolSongmapSub: 'Sections · bars · exact runtime',
    toolRecipes: 'Genre Recipes', toolRecipesSub: 'Load a full-band blueprint',
    statsTitle: 'Your practice', bestStreak: 'best streak', totalMin: 'total minutes', daysPractised: 'days practised',
    bySkill: 'Minutes by skill', measured: 'Measured results', muteBars: 'silent bars survived', tunerHits: 'notes held in tune', warmupsDone: 'warm-ups finished',
    skill_groove: 'Groove', skill_harmony: 'Harmony', skill_keys: 'Keys', skill_fretboard: 'Fretboard', skill_vocals: 'Voice & tuning', skill_songmap: 'Songwriting', skill_learn: 'Lessons',
    settings: 'Settings', language: 'Language', langNote: 'Menus, Today and Progress are translated. Lesson text is English for now.',
    theme: 'Theme', themeStudio: 'Studio dark', themeStage: 'Stage', themeDay: 'Daylight',
    guitarTone: 'Guitar sound', hapticsTap: 'Vibrate on taps', hapticsBeat: 'Vibrate on beat 1 while the groove plays', leftHanded: 'Left-handed fretboard',
    keepAwake: 'Keep screen on', backup: 'Backup', exportBtn: 'Export JSON', importBtn: 'Import JSON', setupAgain: 'First-run setup', redo: 'Run again',
    about: 'Version {v} · saved on this device · samples: FluidR3 GM (CC BY 3.0)',
    soundReal: 'Real instruments', soundLoading: 'Loading sounds…', soundSynth: 'Synth sounds',
    tpStopped: 'Stopped', tpBar: 'Bar {n}', tpSilent: 'Silent bar {n}', tpOne: 'Beat 1!',
    rotateHint: 'Turn the phone sideways to see more',
    skip: 'Skip', back: 'Back', next: 'Next', finish: "Let's go",
    ob1k: 'Welcome · 1 of 4', ob1t: 'What do you play?', ob1x: 'Pick everything you play or want to learn. You can change it later.',
    ob2k: 'Step 2 of 4', ob2t: 'Where are you now?', ob2x: 'This sets the tempo and size of your daily session.',
    ob3k: 'Step 3 of 4', ob3t: 'Your voice range', ob3x: 'Used for the warm-up glide. Not sure? Pick Middle.',
    ob4k: 'Step 4 of 4', ob4t: 'Your goal', ob4x: 'And how long can you practise on a normal day?',
    instVoice: 'Voice', instGuitar: 'Guitar', instBass: 'Bass', instKeys: 'Piano / Keys', instDrums: 'Drums',
    lvl0: 'Total beginner', lvl0x: 'Never played or sung seriously', lvl1: 'Some basics', lvl1x: 'A few chords or grooves', lvl2: 'I play songs', lvl2x: 'Ready to write and perform',
    rangeLow: 'Low', rangeLowx: 'Bass / baritone (E3 → E4)', rangeMid: 'Middle', rangeMidx: 'Tenor / alto (A3 → A4)', rangeHigh: 'High', rangeHighx: 'Soprano / high tenor (C4 → C5)', rangeNone: "I don't sing", rangeNonex: 'Skip vocal steps',
    goalWrite: 'Write songs', goalPerform: 'Perform live', goalBoth: 'Both',
    min10: '10 min', min20: '20 min', min30: '30 min',
    tunerIn: 'In tune.', tunerFlat: 'Flat: tune up / sing slightly higher.', tunerSharp: 'Sharp: tune down / relax and sing slightly lower.',
    tunerListen: 'Listening… play one string or sing one steady note.', tunerStart: '🎤 Start tuner', tunerStop: '■ Stop tuner', tunerOff: 'Tuner stopped. The microphone is off.',
    saved: 'Saved', saving: 'Saving…', notSaved: 'Not saved',
    audioReady: 'Audio: ready', audioTap: 'Audio: tap to start',
    migrated: 'Your v1 progress was moved into v2.'
  },
  ro: {
    tabToday: 'Azi', tabLearn: 'Lecții', tabStudio: 'Studio', tabTune: 'Acordaj', tabProgress: 'Progres',
    titleToday: 'Azi', titleLearn: 'Lecții', titleStudio: 'Studio', titleTune: 'Acordaj și încălzire', titleProgress: 'Progres',
    kickerChapter: 'Capitolul {n}', kickerTool: 'Studio',
    hello0: 'Bună dimineața', hello1: 'Bună ziua', hello2: 'Bună seara',
    helloSub: 'Gata de exersat?',
    streakDays: 'zile la rând', minToday: 'min azi', minWeek: 'min săptămâna asta', stageNow: 'etapa curentă',
    todayPlan: 'Sesiunea de azi', continueTitle: 'Continuă de unde ai rămas', continueTo: 'Continuă: {where}',
    planNoteDone: 'Sesiune încheiată. Bravo: revino mâine ca să păstrezi seria.',
    planNoteLeft: '{done} din {total} pași făcuți · cam {min} minute',
    start: 'Start', done: 'Gata', markDone: 'Bifează',
    stepWarm: 'Încălzirea vocii', stepWarmWhy: 'Întâi vibrația buzelor și fredonatul: zero efort înainte să cânți.',
    stepTune: 'Acordează instrumentul', stepTuneWhy: 'Toate corzile acordate înainte de prima notă.',
    stepGroove: 'Exercițiu de ritm cu măsuri mute', stepGrooveWhy: 'Cântă pe ritm, numără prin măsurile mute și aterizează pe timpul 1. Ținta: {bars} măsuri mute.',
    stepLesson: 'Lecția: {title}', stepLessonWhy: 'Citește capitolul, încearcă fiecare demo, apoi fă testul Capcană → Soluție.',
    stepLessonAll: 'Recapitulează un capitol', stepLessonAllWhy: 'Ai terminat toate capitolele. Revino la cel pentru etapa ta.',
    stepMake: 'Creează: {task}', stepMakeWhy: 'Transformă ce ai învățat în muzică, azi.',
    makeProg: 'o progresie de 4 acorduri', makeVoicing: 'voicing-ul progresiei la clape', makeFret: 'găsește tonicile pe grif',
    makeLyrics: '4 versuri și verifică vocalele', makeSong: 'harta unei piese întregi', makeGate: 'verificarea finală de pregătire',
    learnIntro: 'Opt capitole, în ordinea folosită de un profesor. Fiecare capitol se termină cu un test Capcană → Soluție. Bifează capitolul când îl termini.',
    studioIntro: 'Fiecare unealtă pe tot ecranul. Bara de redare de jos ține ritmul pornit cât schimbi uneltele.',
    chapterDone: 'Capitol terminat', markChapter: 'Marchează capitolul ca terminat', nextChapter: 'Capitolul următor', quizHint: 'Atinge o soluție ca s-o vezi',
    quizScore: '{n} din {total} soluții descoperite', reveal: 'Atinge ca să vezi soluția',
    toolGroove: 'Ritm', toolGrooveSub: 'Secvențiator tobe · măsuri mute',
    toolHarmony: 'Armonie', toolHarmonySub: 'Game · acorduri · progresii',
    toolKeys: 'Clape', toolKeysSub: 'Claviatură · voicing-uri · fără „noroi”',
    toolFretboard: 'Grif', toolFretboardSub: 'Chitară și bas · toate acordajele',
    toolLyrics: 'Versuri', toolLyricsSub: 'Silabe · vocale pe note înalte',
    toolSongmap: 'Harta piesei', toolSongmapSub: 'Secțiuni · măsuri · durată exactă',
    toolRecipes: 'Rețete pe genuri', toolRecipesSub: 'Încarcă un plan pentru toată trupa',
    statsTitle: 'Exersatul tău', bestStreak: 'cea mai lungă serie', totalMin: 'minute în total', daysPractised: 'zile de exersat',
    bySkill: 'Minute pe abilități', measured: 'Rezultate măsurate', muteBars: 'măsuri mute trecute', tunerHits: 'note ținute acordat', warmupsDone: 'încălziri terminate',
    skill_groove: 'Ritm', skill_harmony: 'Armonie', skill_keys: 'Clape', skill_fretboard: 'Grif', skill_vocals: 'Voce și acordaj', skill_songmap: 'Compoziție', skill_learn: 'Lecții',
    settings: 'Setări', language: 'Limba', langNote: 'Meniurile, Azi și Progres sunt traduse. Textul lecțiilor e deocamdată în engleză.',
    theme: 'Temă', themeStudio: 'Studio întunecat', themeStage: 'Scenă', themeDay: 'Lumină de zi',
    guitarTone: 'Sunet de chitară', hapticsTap: 'Vibrație la atingere', hapticsBeat: 'Vibrație pe timpul 1 cât merge ritmul', leftHanded: 'Grif pentru stângaci',
    keepAwake: 'Ține ecranul aprins', backup: 'Copie de siguranță', exportBtn: 'Exportă JSON', importBtn: 'Importă JSON', setupAgain: 'Configurarea inițială', redo: 'Din nou',
    about: 'Versiunea {v} · salvat pe acest dispozitiv · mostre: FluidR3 GM (CC BY 3.0)',
    soundReal: 'Instrumente reale', soundLoading: 'Se încarcă sunetele…', soundSynth: 'Sunete sintetizate',
    tpStopped: 'Oprit', tpBar: 'Măsura {n}', tpSilent: 'Măsură mută {n}', tpOne: 'Timpul 1!',
    rotateHint: 'Întoarce telefonul pe orizontală ca să vezi mai mult',
    skip: 'Sari peste', back: 'Înapoi', next: 'Înainte', finish: 'Să începem',
    ob1k: 'Bun venit · 1 din 4', ob1t: 'La ce cânți?', ob1x: 'Alege tot ce cânți sau vrei să înveți. Poți schimba oricând.',
    ob2k: 'Pasul 2 din 4', ob2t: 'Unde ești acum?', ob2x: 'Asta stabilește tempoul și mărimea sesiunii zilnice.',
    ob3k: 'Pasul 3 din 4', ob3t: 'Registrul vocii', ob3x: 'Folosit pentru glisando la încălzire. Nu știi? Alege Mediu.',
    ob4k: 'Pasul 4 din 4', ob4t: 'Obiectivul tău', ob4x: 'Și cât poți exersa într-o zi obișnuită?',
    instVoice: 'Voce', instGuitar: 'Chitară', instBass: 'Bas', instKeys: 'Pian / clape', instDrums: 'Tobe',
    lvl0: 'Începător total', lvl0x: 'N-am cântat niciodată serios', lvl1: 'Câteva baze', lvl1x: 'Câteva acorduri sau ritmuri', lvl2: 'Cânt piese', lvl2x: 'Gata să compun și să cânt live',
    rangeLow: 'Grav', rangeLowx: 'Bas / bariton (E3 → E4)', rangeMid: 'Mediu', rangeMidx: 'Tenor / alto (A3 → A4)', rangeHigh: 'Înalt', rangeHighx: 'Soprană / tenor înalt (C4 → C5)', rangeNone: 'Nu cânt vocal', rangeNonex: 'Fără pașii vocali',
    goalWrite: 'Să compun', goalPerform: 'Să cânt live', goalBoth: 'Amândouă',
    min10: '10 min', min20: '20 min', min30: '30 min',
    tunerIn: 'Acordat.', tunerFlat: 'Prea jos: acordează mai sus / cântă puțin mai sus.', tunerSharp: 'Prea sus: acordează mai jos / relaxează-te și cântă puțin mai jos.',
    tunerListen: 'Ascult… cântă o coardă sau o notă ținută.', tunerStart: '🎤 Pornește acordorul', tunerStop: '■ Oprește acordorul', tunerOff: 'Acordor oprit. Microfonul e închis.',
    saved: 'Salvat', saving: 'Se salvează…', notSaved: 'Nesalvat',
    audioReady: 'Audio: pornit', audioTap: 'Audio: atinge ca să pornești',
    migrated: 'Progresul din v1 a fost mutat în v2.'
  }
};
// Romanian chapter titles for the Learn path (lesson bodies stay English in v2.0).
const CHAPTER_TITLES = {
  en: ['The Ear, Body & Brain', 'Pulse, Pocket & Drums', 'The Harmonic Map', 'Piano & Keys Studio', 'Guitar & 4-String Bass', 'Vocals, Pitch & Lyrics', 'Genre Recipes & Song Map', 'The 0-to-Hero Gate'],
  ro: ['Urechea, corpul și creierul', 'Puls, groove și tobe', 'Harta armonică', 'Studioul de pian și clape', 'Chitară și bas cu 4 corzi', 'Voce, intonație și versuri', 'Rețete pe genuri și harta piesei', 'Poarta de la zero la erou']
};
let LANG = 'en';
function t(key, vars) {
  let s = (I18N[LANG] && I18N[LANG][key]) || I18N.en[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
function chapterTitle(n) { return (CHAPTER_TITLES[LANG] || CHAPTER_TITLES.en)[n - 1]; }
function applyI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
}
