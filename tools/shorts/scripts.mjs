// The scripts of the five reel series. One idea per reel; the first card must land without sound; the last picture leads
// back to the first. Facts and lyrics only from the band's own sheets; jokes are on us or told by the monkey.
// kind: card | news | video. v/ss = which music video and from which second. for = seconds.
const news = (text, secs, o = {}) => ({ kind: 'news', text, for: secs, ...o });
const card = (bg, text, secs, o = {}) => ({ kind: 'card', bg, text, for: secs, ...o });
const video = (v, ss, secs, o = {}) => ({ kind: 'video', v, ss, for: secs, ...o });
const chat = (who, msgs, secs, o = {}) => ({ kind: 'chat', who, msgs, for: secs, ...o });
const lock = (clock, notes, secs, o = {}) => ({ kind: 'lock', day: 'Tuesday', clock, notes, for: secs, ...o });
const fx = (name, at = 0, gain = 0.6, dur) => ({ fx: `${name}-1`, at, gain, ...(dur ? { dur } : {}) });
const bed = (v, ss, gain = 0.16) => ({ v, ss, gain, low: 420 });
const tag = '#bleedingdebts316';

export const SHORTS = [
  { id: 'loud-1659', series: 'quiet-loud', says: 'boss at 16:59 asks for one quick thing; inside: time to jump this ship',
    beats: [chat('Boss', [{ t: '16:59 😊', y: 480, old: true }, { t: 'Quick one before you go?', y: 700, old: true }], 1.6, { sound: [fx('click', 0.05, 0.35)] }),
      chat('Boss', [{ t: '16:59 😊', y: 480, old: true }, { t: 'Quick one before you go?', y: 700, old: true }, { t: 'Sure! No problem 🙂', y: 1010, me: true, at: 0.15 }], 1.5, { sound: [fx('click', 0.15, 0.4)] }),
      video('c', 41.2, 2.75, { hit: true, x: 0.25, gamma: 1.55, gain: 1.35, lyric: [[0, 'TIME TO JUMP THIS SHIP']], punch: [0.7, 1.4, 2.1], sound: [fx('impact', 0, 0.5)] }),
      video('c', 86.4, 1.2, { x: 0.5, gamma: 1.5, gain: 1.3, hit: true, punch: [0.4, 0.8] }),
      chat('Boss', [{ t: 'Quick one before you go?', y: 480, old: true }, { t: 'Sure! No problem 🙂', y: 790, me: true, old: true }, { t: 'And one more thing', y: 1090, at: 0.5 }], 1.7, { status: 'typing…', sound: [fx('click', 0.5, 0.45)] })],
    caption: `When your boss asks for one quick thing at 16:59\nGroove metal for people with day jobs. The song is cornucopium.\nSend this to your 16:59 coworker.\n\n#worklife #metalmemes #groovemetal #christianmetal ${tag}` },
  { id: 'loud-3am', series: 'quiet-loud', says: '3 am, finally calm, then the brain: our past says hello',
    beats: [lock('3:00', [], 0.9, { first: true }), lock('3:00', [{ from: 'BRAIN · now', t: 'You awake?', y: 800, at: 0 }], 1.4, { sound: [fx('click', 0, 0.5)] }),
      lock('3:00', [{ from: 'BRAIN · now', t: 'Remember that thing you said in 2014?', y: 800, at: 0 }, { from: 'BRAIN · 1 min ago', t: 'You awake?', y: 1140, old: true }], 1.8, { sound: [fx('click', 0, 0.5), fx('heartbeat', 0.2, 0.5, 1.5)] }),
      video('i', 83.7, 4.2, { hit: true, x: 0.42, gamma: 1.25, gain: 1.35, size: 200, lyric: [[0, 'DOWN THE RABBIT HOLE'], [1.25, 'OUR PAST SAYS HELLO']], punch: [1.25, 2.6], sound: [fx('impact', 0, 0.5)] }),
      lock('3:01', [{ from: 'BRAIN · now', t: 'Anyway. Good night.', y: 800, at: 0.35 }], 1.6, { sound: [fx('click', 0.35, 0.5)] })],
    caption: `Overthinking at 3am, told with metal\nThe song is InsurREXion (MANIA), alternative metal from Romania.\nSend this to your 3am friend.\n\n#overthinking #3amthoughts #metalmemes #christianmetal ${tag}` },
  { id: 'loud-payday', series: 'quiet-loud', says: 'payday at 9:00, bills by 9:02, impending claustrophobia',
    beats: [card('gold', 'Payday.\nI am rich.', 1.5, { small: 'Tuesday, 9:00', size: 270, top: 480, first: true, sound: [fx('shutter', 0.05, 0.4)] }), card('gold', '9:02', 2.5, { top: 330, size: 260, bills: [['Rent', '−'], ['Electricity', '−'], ['Internet', '−'], ['Food', '−'], ['Gas', '−']], step: 0.42, sound: [0, 1, 2, 3, 4].map((i) => fx('click', i * 0.42, 0.45 + i * 0.1)) }),
      video('k', 68.7, 3.9, { hit: true, x: 0.28, gamma: 1.6, gain: 1.35, size: 190, lyric: [[0.1, 'IMPENDING CLAUSTRO­PHOBIA']], punch: [1.1, 2.1, 3.0], sound: [fx('impact', 0, 0.5)] }), card('gold', 'Next payday:\nrich again.', 1.4, { size: 230, top: 520, sound: [fx('shutter', 0, 0.4)] })],
    caption: `Payday: how long being rich lasts\nGroove metal made after the day job. The song is Killer Maze.\nSend this to your broke-by-9:02 friend.\n\n#payday #adulting #metalmemes #groovemetal ${tag}` },
  { id: 'news-finalmix', series: 'monkey-news', says: 'the monkey reports: the final mix is not final',
    beats: [news('Your “final mix” isn’t final', 1.9, { kick: 'BREAKING', first: true, sound: [fx('boom', 0, 0.5), bed('c', 86)] }), card('paper', 'final_FINAL\n_v3_REAL\n(2).wav', 1.9, { size: 235, top: 330, cat: 'deadpan', sound: [fx('glitch', 0, 0.5), bed('c', 88)] }), news('Experts: step away from the snare', 1.9, { sound: [bed('c', 90)] }),
      card('paper', '“One tiny\nchange.”', 1.5, { size: 270, top: 330, small: 'RUSH, 2:14 AM', cat: 'smug', sound: [fx('tapestop', 0, 0.4)] }), news('Good night. See you at mix 38.', 1.7, { still: true }), video('c', 86.4, 1.2, { hit: true, x: 0.45, gamma: 1.5, gain: 1.3, punch: [0.4, 0.8] })],
    caption: `The final mix is never the final mix\nRUSH mixes every song we release, after work.\nSend this to whoever says “one tiny change”.\n\n#homestudio #mixing #metalmemes #bandlife ${tag}` },
  { id: 'news-aunt', series: 'monkey-news', says: 'the aunt asks which Christian music; Psalm 150:5 mentions loud cymbals',
    beats: [news('Aunt asks: “Which Christian music?”', 2.0, { kick: 'BREAKING', first: true, size: 140, sound: [fx('boom', 0, 0.5), bed('g', 60)] }), card('paper', '“The loud\nkind.”', 1.4, { size: 270, top: 330, small: 'Nephew, 28', cat: 'smug', sound: [bed('g', 62)] }), news('Aunt still waiting for the quiet song', 1.9, { size: 140, sound: [bed('g', 64)] }),
      news('Psalm 150:5 mentions loud cymbals', 2.2, { still: true, size: 140, kick: 'FACT CHECK' }), video('g', 107.4, 2.4, { hit: true, x: 0.2, gamma: 1.35, gain: 1.35, text: 'We rest\nour case.', top: 1180, punch: [0.6, 1.2, 1.8], sound: [fx('impact', 0, 0.5)] })],
    caption: `Christian metal, explained to your family\nPsalm 150:5 asks for loud cymbals. So does this band.\nThe song is Gray Gatz Be.\nSend this to the aunt who asked. Or don’t.\n\n#christianmetal #christianmemes #metalmemes #psalm150 ${tag}` },
  { id: 'news-chimp', series: 'monkey-news', says: 'a real lyric: become like the oak tree or else into a chimpanzee; the monkey was not consulted',
    beats: [news('Singer says: grow, or become a chimpanzee', 2.1, { kick: 'BREAKING', first: true, size: 132, sound: [fx('boom', 0, 0.5), bed('i', 100)] }), video('i', 125.0, 1.9, { x: 0.45, gamma: 1.3, size: 170, lyric: [[0, 'BECOME LIKE THE OAK TREE']], hit: true }), video('i', 131.6, 2.0, { x: 0.42, gamma: 1.6, size: 170, lyric: [[0, 'OR ELSE INTO A CHIMPANZEE']], punch: [0.9] }),
      news('I am right here.', 1.7, { still: true, zoomface: true, size: 190 }), news('Nobody asked me.', 1.6, { still: true, size: 190 }), news('Good night. Grow.', 1.3, { size: 190, sound: [fx('boom', 0, 0.4)] })],
    caption: `Metal lyrics, reviewed by a monkey\nYes, that is a real line from our song InsurREXion (MANIA).\nSend this to the friend who is still a chimpanzee.\n\n#metalmemes #funnylyrics #christianmetal #alternativemetal ${tag}` },
  { id: 'guess-impending', series: 'guess', says: 'finish the lyric: impending ___; doom, claustrophobia or Monday',
    beats: [video('k', 68.7, 1.2, { x: 0.28, gamma: 1.6, gain: 1.3, text: 'Finish\nthe lyric', first: true, size: 240 }),
      video('k', 69.85, 4.2, { freeze: true, mute: true, x: 0.28, gamma: 1.4, zoom: 0.02, dim: true, text: '“Impending ?”', size: 170, top: 300, options: ['A  Doom', 'B  Claustrophobia', 'C  Monday'], otop: 500, count: 4, sound: [fx('tapestop', 0, 0.5), ...[1, 2, 3].map((i) => fx('click', i, 0.6))] }),
      video('k', 68.7, 3.4, { hit: true, x: 0.28, gamma: 1.6, gain: 1.35, size: 190, lyric: [[0, 'IMPENDING CLAUSTRO­PHOBIA'], [2.3, 'MONDAY FELT RIGHT']], punch: [1.1, 2.3], sound: [fx('impact', 0, 0.5)] })],
    caption: `Guess the metal lyric in 3 seconds\nThe song is Killer Maze, groove metal from Romania.\nBe honest: A, B or C?\n\n#guessthelyric #metalhead #groovemetal #christianmetal ${tag}` },
  { id: 'useful-scream', series: 'useful-heavy', says: 'why a scream should never hurt: warm up, air not throat, stop when it hurts',
    beats: [video('k', 56.9, 1.7, { hit: true, x: 0.3, gamma: 1.7, text: 'Screaming\nshould\nnever hurt', size: 215, top: 1010, first: true }),
      video('k', 65.0, 2.0, { dim: true, mute: true, num: '1', x: 0.4, gamma: 1.5, text: 'Warm up\nquietly first.', size: 205, top: 660, sound: [bed('k', 60, 0.35)] }), video('k', 71.6, 2.3, { dim: true, mute: true, num: '2', x: 0.35, gamma: 1.5, text: 'Push with air,\nnot with\nyour throat.', size: 195, top: 660, sound: [bed('k', 62, 0.35)] }), card('stop', 'It hurts?\nStop today.', 2.0, { size: 250, top: 560, small: 'Rule 3', sound: [fx('scratch', 0, 0.5)] }),
      video('k', 59.6, 2.0, { hit: true, x: 0.28, gamma: 1.7, text: 'Save your voice.\nThen use it.', size: 190, top: 1130, punch: [0.7, 1.4] })],
    caption: `How to scream without hurting your voice\nMetal vocals: warm up, use air, stop when it hurts. If it keeps hurting, see a voice doctor.\nSend this to the friend who screams in the car.\n\n#harshvocals #screamingtechnique #metalvocals #vocaltips ${tag}` },
  { id: 'useful-finish', series: 'useful-heavy', says: 'how to finish songs with a day job: hum it, one small job a night, finish it ugly',
    beats: [video('i', 81.2, 1.7, { hit: true, x: 0.48, gamma: 1.25, text: 'How to finish\nsongs with\na day job', size: 200, top: 1000, first: true }),
      video('i', 42.0, 2.0, { dim: true, mute: true, num: '1', x: 0.5, text: 'Hum the idea\ninto your phone.', size: 185, top: 660, sound: [bed('i', 100, 0.35), fx('click', 0, 0.4)] }), video('c', 96.0, 2.0, { dim: true, mute: true, num: '2', x: 0.5, text: 'One small job\na night. One.', size: 195, top: 660, sound: [bed('i', 102, 0.35), fx('click', 0, 0.4)] }), card('ink', 'Finish it ugly.\nFix it later.', 2.1, { size: 215, top: 380, small: 'Rule 3', cat: 'cry', sound: [bed('i', 104, 0.4), fx('click', 0, 0.4)] }),
      video('i', 86.4, 1.9, { hit: true, x: 0.46, gamma: 1.25, text: 'Tonight:\njust one riff.', size: 215, top: 1090, punch: [0.7, 1.3] })],
    caption: `How to finish songs when you have a day job\nOur band made four like this: after work, no label, one small job at a time.\nSend this to the friend with 40 unfinished songs.\n\n#songwriting #homerecording #indiemusician #metalproducer ${tag}` },
];
