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
    beats: [chat('Boss · 16:59', [{ t: 'Quick one before you go?', y: 620, big: true, at: 0, old: true }], 1.3, { status: 'typing…', zoom: 0.05, sound: [fx('click', 0.02, 0.5)] }),
      chat('Boss · 16:59', [{ t: 'Quick one before you go?', y: 620, big: true, old: true }, { t: 'Sure! 🙂', y: 1130, big: true, me: true, at: 0.1 }], 1.2, { sound: [fx('click', 0.1, 0.5)] }),
      video('c', 41.2, 2.75, { hit: true, x: 0.25, gamma: 1.65, gain: 1.35, size: 250, lyric: [[0, 'TIME TO JUMP THIS SHIP']], punch: [0.7, 1.4, 2.1], sound: [fx('impact', 0, 0.5)] }),
      video('c', 86.4, 1.2, { x: 0.5, gamma: 1.6, gain: 1.3, hit: true, punch: [0.4, 0.8] }),
      chat('Boss · 17:00', [{ t: 'And one more thing', y: 620, big: true, at: 0.35 }], 1.5, { status: 'typing…', sound: [fx('click', 0.35, 0.5)] })],
    caption: `When your boss asks for one quick thing at 16:59\nGroove metal for people with day jobs. The song is cornucopium.\nSend this to your 16:59 coworker.\n\n#worklife #metalmemes #groovemetal #christianmetal ${tag}` },
  { id: 'loud-3am', series: 'quiet-loud', says: '3 am and the brain remembers that thing you said in 2014: our past says hello',
    beats: [lock('3:00', [{ from: 'BRAIN · now', t: 'Remember that thing you said in 2014?', y: 800, big: true, old: true }], 1.9, { sound: [fx('click', 0.02, 0.6), fx('heartbeat', 0.3, 0.5, 1.5)] }), lock('3:00', [{ from: 'BRAIN · now', t: 'I have the full video.', y: 800, big: true, at: 0 }], 1.5, { sound: [fx('click', 0, 0.6)] }),
      video('i', 83.7, 1.55, { hit: true, x: 0.42, gamma: 1.35, gain: 1.35, size: 230, lyric: [[0, 'DOWN THE RABBIT HOLE'], [1.25, 'OUR PAST']], sound: [fx('impact', 0, 0.5)] }), video('i', 86.4, 1.7, { hit: true, x: 0.46, gamma: 1.35, gain: 1.35, size: 250, lyric: [[0, 'OUR PAST SAYS HELLO']], punch: [0.8] }),
      lock('3:01', [{ from: 'BRAIN · now', t: 'Anyway. Good night.', y: 800, big: true, at: 0.2 }], 1.5, { sound: [fx('click', 0.2, 0.6)] })],
    caption: `Overthinking at 3am, told with metal\nThe song is InsurREXion (MANIA), alternative metal from Romania.\nWhat year does your brain pick?\n\n#overthinking #3amthoughts #metalmemes #christianmetal ${tag}` },
  { id: 'loud-fine', series: 'quiet-loud', says: 'mum asks if everything is fine; inside: burning closet',
    beats: [chat('Mum', [{ t: 'Everything okay? ❤️', y: 620, big: true, old: true }], 1.3, { sound: [fx('click', 0.02, 0.5)] }), chat('Mum', [{ t: 'Everything okay? ❤️', y: 620, big: true, old: true }, { t: 'Yes! All good 😊', y: 1060, big: true, me: true, at: 0.1 }], 1.3, { sound: [fx('click', 0.1, 0.5)] }),
      video('g', 107.4, 2.9, { hit: true, x: 0.2, gamma: 1.4, gain: 1.35, size: 280, lyric: [[0, 'BURNING CLOSET']], punch: [0.8, 1.6, 2.3], sound: [fx('impact', 0, 0.5)] }),
      chat('Mum', [{ t: 'Did you eat?', y: 620, big: true, at: 0.15 }], 1.6, { status: 'typing…', sound: [fx('click', 0.15, 0.5)] })],
    caption: `“All good” and other metal lyrics\nThe song is Gray Gatz Be, groove metal about facing the past.\nSend this to whoever always says “all good”.\n\n#allgood #metalmemes #groovemetal #christianmetal ${tag}` },
  { id: 'loud-payday', series: 'quiet-loud', says: 'payday at 9:00, balance zero by 9:02, impending claustrophobia',
    beats: [card('gold', 'Payday.\nI am rich.', 1.2, { small: '9:00', size: 290, top: 480, first: true, sound: [fx('shutter', 0.05, 0.5)] }), card('gold', '9:02', 2.2, { top: 300, size: 260, bills: [['Rent', '✕'], ['Electricity', '✕'], ['Food', '✕'], ['Gas', '✕']], total: 'Balance: 0', step: 0.3, sound: [0, 1, 2, 3].map((i) => fx('click', i * 0.3, 0.5 + i * 0.1)).concat(fx('subdrop', 1.35, 0.5)) }),
      video('k', 68.7, 3.3, { hit: true, x: 0.28, gamma: 1.65, gain: 1.35, size: 220, lyric: [[0, 'IMPENDING CLAUSTRO­PHOBIA']], punch: [1.1, 2.1], sound: [fx('impact', 0, 0.5)] }), card('gold', 'See you\nnext\npayday.', 1.3, { size: 290, top: 430, sound: [fx('shutter', 0, 0.5)] })],
    caption: `Payday lasts two minutes\nGroove metal made after the day job. The song is Killer Maze.\nWhat takes your first bite?\n\n#payday #adulting #metalmemes #groovemetal ${tag}` },
  { id: 'news-finalmix', series: 'monkey-news', says: 'the file is called final_FINAL_v3_REAL (2).wav; the monkey reports that it is not final',
    beats: [card('paper', 'final_FINAL\n_v3_REAL\n(2).wav', 1.5, { size: 260, top: 330, first: true, cat: 'deadpan', sound: [fx('glitch', 0.02, 0.6), bed('c', 86)] }), news('It was not the final mix', 1.7, { kick: 'BREAKING', size: 175, sound: [fx('boom', 0, 0.5), bed('c', 88)] }), card('paper', '“One tiny\nchange.”', 1.4, { size: 290, top: 330, small: 'RUSH, 2:14 AM', cat: 'smug', sound: [fx('tapestop', 0, 0.4)] }),
      news('Experts: step away from the snare', 1.7, { size: 160, sound: [bed('c', 90)] }), news('Good night. See you at mix 38.', 1.5, { size: 165, still: true }), video('c', 86.4, 1.2, { hit: true, x: 0.5, gamma: 1.6, gain: 1.3, punch: [0.4, 0.8] })],
    caption: `The final mix is never the final mix\nRUSH mixes every song we release, after work.\nSend this to whoever says “one tiny change”.\n\n#homestudio #mixing #metalmemes #bandlife ${tag}` },
  { id: 'news-aunt', series: 'monkey-news', says: 'the aunt asks which Christian music; the loud kind; Psalm 150:5 mentions loud cymbals',
    beats: [news('Aunt asks: “Which Christian music?”', 1.8, { kick: 'BREAKING', first: true, size: 165, sound: [fx('boom', 0, 0.5), bed('g', 60)] }), card('paper', '“The loud\nkind.”', 1.4, { size: 320, top: 330, small: 'Nephew', cat: 'smug', sound: [bed('g', 62)] }),
      news('Psalm 150:5 mentions loud cymbals', 1.9, { still: true, size: 165, kick: 'FACT CHECK' }), video('g', 107.4, 2.5, { hit: true, x: 0.2, gamma: 1.4, gain: 1.35, text: 'We rest\nour case.', size: 250, top: 1060, punch: [0.6, 1.2, 1.8], sound: [fx('impact', 0, 0.5)] })],
    caption: `Christian metal, explained to your family\nPsalm 150:5 asks for loud cymbals. So does this band.\nWhat did your family say about your music?\n\n#christianmetal #christianmemes #metalmemes #psalm150 ${tag}` },
  { id: 'news-chimp', series: 'monkey-news', says: 'the monkey reads our lyrics and is upset: become like the oak tree or else into a chimpanzee',
    beats: [news('Monkey reads our lyrics. Monkey is upset.', 1.9, { kick: 'BREAKING', first: true, size: 165, sound: [fx('boom', 0, 0.5), bed('i', 100)] }), video('i', 125.0, 1.7, { x: 0.45, gamma: 1.35, size: 230, lyric: [[0, 'BECOME LIKE THE OAK TREE']], hit: true }), video('i', 132.1, 1.7, { x: 0.52, gamma: 1.6, size: 230, lyric: [[0, 'OR ELSE INTO A CHIMPANZEE']], punch: [0.8] }),
      news('I am right here.', 1.5, { still: true, zoomface: true, size: 220 }), news('Nobody asked me.', 1.5, { still: true, size: 220 })],
    caption: `Metal lyrics, reviewed by a monkey\nYes, that is a real line from our song InsurREXion (MANIA).\nOak tree or chimpanzee: which one are you today?\n\n#metalmemes #funnylyrics #christianmetal #alternativemetal ${tag}` },
  { id: 'news-neighbour', series: 'monkey-news', says: 'the neighbour hates our riff, then hums it',
    beats: [news('Neighbour hates our new riff', 1.6, { kick: 'BREAKING', first: true, size: 185, sound: [fx('boom', 0, 0.5), bed('k', 8)] }), card('paper', '“Turn that\ndown!”', 1.2, { size: 300, top: 420, small: 'Neighbour, 18:04', sound: [fx('impact', 0, 0.4)] }), news('Neighbour is now humming the riff', 1.8, { kick: 'UPDATE', size: 165, sound: [bed('k', 10)] }),
      card('paper', '“Play it\nagain.”', 1.2, { size: 320, top: 420, small: 'Neighbour, 18:09' }), video('k', 57.0, 2.3, { hit: true, x: 0.3, gamma: 1.7, gain: 1.35, text: 'Good\nneighbour.', size: 250, top: 1060, punch: [0.7, 1.4], sound: [fx('impact', 0, 0.5)] })],
    caption: `When the neighbour starts humming your riff\nSatire by our monkey. The riff is real: Killer Maze, groove metal from Romania.\nSend this to your neighbour. Carefully.\n\n#neighbours #metalmemes #groovemetal #guitarriff ${tag}` },
  { id: 'guess-impending', series: 'guess', says: 'finish the lyric: impending what; doom, claustrophobia or Monday',
    beats: [video('k', 68.7, 1.2, { x: 0.28, gamma: 1.65, gain: 1.3, text: 'Finish\nthe lyric', first: true, size: 300, top: 280 }),
      video('k', 69.85, 3.1, { freeze: true, mute: true, x: 0.28, gamma: 1.4, zoom: 0.02, dim: true, text: '“Impending ?”', size: 185, top: 290, options: ['A  Doom', 'B  Claustrophobia', 'C  Monday'], otop: 520, count: 3, sound: [fx('tapestop', 0, 0.5), ...[1, 2].map((i) => fx('click', i, 0.7))] }),
      video('k', 68.7, 1.2, { hit: true, x: 0.28, gamma: 1.65, gain: 1.35, size: 260, lyric: [[0, 'IMPENDING']], sound: [fx('impact', 0, 0.5)] }), video('k', 69.9, 2.3, { x: 0.28, gamma: 1.5, gain: 1.35, steady: true, text: '“Impending', size: 185, top: 290, options: ['A  Doom', 'B  Claustrophobia ✓', 'C  Monday'], right: 1, otop: 520, punch: [0.1] })],
    caption: `Guess the metal lyric in 3 seconds\nThe song is Killer Maze, groove metal from Romania.\nBe honest: A, B or C?\n\n#guessthelyric #metalhead #groovemetal #christianmetal ${tag}` },
  { id: 'useful-scream', series: 'useful-heavy', says: 'throat hurts after screaming: three fixes; warm up, air not throat, stop when it hurts',
    beats: [video('k', 56.9, 1.6, { hit: true, x: 0.3, gamma: 1.75, text: 'Throat hurts\nafter\nscreaming?', size: 235, top: 930, first: true }),
      video('k', 65.0, 1.9, { dim: true, mute: true, num: '1', x: 0.4, gamma: 1.6, text: 'Warm up\nquietly first.', size: 225, top: 660, sound: [bed('k', 60, 0.35)] }), video('k', 71.6, 2.2, { dim: true, mute: true, num: '2', x: 0.35, gamma: 1.6, text: 'Push with air,\nnot with\nyour throat.', size: 210, top: 660, sound: [bed('k', 62, 0.35)] }), card('stop', 'Still hurts?\nStop today.', 1.9, { size: 260, top: 560, small: 'Fix 3', sound: [fx('scratch', 0, 0.5)] }),
      video('k', 57.0, 1.5, { hit: true, x: 0.3, gamma: 1.75, text: 'Then\nscream.', size: 280, top: 960, punch: [0.7] })],
    caption: `Throat hurts after screaming? 3 fixes\nMetal vocals: warm up, use air, stop when it hurts. If it keeps hurting, see a voice doctor.\nSave it for your next rehearsal, or send it to a hoarse friend.\n\n#harshvocals #screamingtechnique #metalvocals #vocaltips ${tag}` },
  { id: 'useful-finish', series: 'useful-heavy', says: '40 unfinished songs, same: hum it, one small job a night, finish it ugly',
    beats: [video('i', 81.2, 1.6, { hit: true, x: 0.48, gamma: 1.3, text: '40 unfinished\nsongs?\nSame.', size: 240, top: 930, first: true }),
      video('i', 81.4, 1.9, { dim: true, mute: true, num: '1', x: 0.48, text: 'Hum the idea\ninto your phone.', size: 205, top: 660, sound: [bed('i', 100, 0.35), fx('click', 0, 0.4)] }), video('c', 96.0, 1.9, { dim: true, mute: true, num: '2', x: 0.5, text: 'One small job\na night. One.', size: 220, top: 660, sound: [bed('i', 102, 0.35), fx('click', 0, 0.4)] }), card('ink', 'Finish it\nugly.\nFix it later.', 1.9, { size: 250, top: 330, small: '3', cat: 'cry', sound: [bed('i', 104, 0.4), fx('click', 0, 0.4)] }),
      video('i', 86.4, 1.6, { hit: true, x: 0.46, gamma: 1.3, text: 'Tonight:\none riff.', size: 270, top: 980, punch: [0.7] })],
    caption: `How to finish songs when you have a day job\nOur band made four like this: after work, no label, one small job at a time.\nHow many unfinished songs are on your phone?\n\n#songwriting #homerecording #indiemusician #metalproducer ${tag}` },
  { id: 'means-closet', series: 'what-it-means', says: 'what burning closet means: coming to terms with the past',
    beats: [video('g', 107.4, 1.8, { hit: true, x: 0.2, gamma: 1.4, gain: 1.3, text: 'What is a\n“burning\ncloset”?', size: 240, top: 930, first: true }), video('g', 180.5, 2.0, { mute: true, x: 0.6, gamma: 1.3, text: 'It is a song\nabout\nthe past.', size: 230, top: 930, sound: [bed('g', 60, 0.45)] }), video('g', 199.0, 2.1, { mute: true, x: 0.5, gamma: 1.0, text: 'And making\npeace\nwith it.', size: 230, top: 930, sound: [bed('g', 62, 0.45)] }),
      video('g', 104.0, 0.45, { mute: true, x: 0.3, gamma: 1.4 }), video('g', 107.4, 2.6, { hit: true, x: 0.2, gamma: 1.4, gain: 1.35, size: 280, lyric: [[0, 'BURNING CLOSET']], punch: [0.8, 1.6] })],
    caption: `Gray Gatz Be meaning: making peace with your past\nChristian groove metal from Romania.\nSend this to someone who is finally opening that door.\n\n#songmeaning #christianmetal #groovemetal #healing ${tag}` },
];
