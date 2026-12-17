// Built-in templates. An edit template says HOW to cut (beats per cut, effects, transitions, filter,
// text, SFX); a viral format also carries a script (hook + text beats) and works with photos or clips.
// Templates are data: the auto-editor (autoedit.js) turns one + your media + a song into a timeline.

export const CATEGORIES = [
  { id: 'foryou', name: 'For you' },
  { id: 'beat', name: 'Beat sync' },
  { id: 'viral', name: 'Viral formats' },
  { id: 'lyrics', name: 'Lyrics' },
  { id: 'trailer', name: 'Trailer' },
  { id: 'worship', name: 'Worship' },
  { id: 'vlog', name: 'Vlog' },
  { id: 'slideshow', name: 'Slideshow' },
];

// beats: cut every N beats (energy can halve it); fx: effect pool per cut; tr: transition pool;
// filter: look id (filters.js); speed: 'ramp' | number; text: hook style; sfx: sound per cut type.
const T = (o) => ({ aspect: '9:16', clips: '3-20', beats: 2, fx: [], tr: ['cut'], filter: 'none', filterAmt: 1, speed: 1, zoom: 'none', text: null, sfx: {}, cat: ['beat'], energyCuts: true, ...o });

// ---- BD316 Signature: learned from Dip's own videos on Drive (analysed 17 Dec 2026) ----
// cornucopium (official, 2:05, 100 BPM): 28 cuts; verses hold 4-8 beats, the chorus cuts ~2x faster
// with 1-frame solarize/flash hits; the break is all B-roll (pills, birds, fog, street lights);
// night footage graded purple/magenta with crushed blacks (mean luma 33/255); every lyric line
// in small yellow italic at the bottom; opens on a thin yellow italic title card on black.
// Launch shorts (13 s, 9:16): median shot 0.3-0.4 s, two-line white hook that changes every
// ~3 s, song title mid-frame, yellow lyric line, site line scrolling at the end, teal duotone.
// phases: per song section; role 'perf' = performance footage, 'broll' = cutaways.
export const SIGNATURE_PHASES = {
  intro: { beats: 8, role: 'broll', tr: ['dissolve', 'black'], fx: ['vignette'] },
  verse: { beats: 4, role: 'perf', broll: 0.2, tr: ['cut', 'cut', 'dissolve'], fx: ['push'] },
  chorus: { beats: 2, role: 'perf', broll: 0.15, tr: ['cut', 'flash', 'cut', 'glitch'], fx: ['poster', 'flash', 'rgb', 'punch'] },
  drop: { beats: 1, role: 'perf', tr: ['cut', 'flash', 'glitch'], fx: ['poster', 'flash', 'rgb', 'shake', 'punch'] },
  solo: { beats: 2, role: 'perf', tr: ['cut', 'whip'], fx: ['poster', 'rgb', 'shake'] },
  break: { beats: 8, role: 'broll', broll: 0.85, tr: ['dissolve', 'black'], fx: ['vignette'] },
  outro: { beats: 8, role: 'broll', tr: ['black', 'dissolve'], fx: ['vignette'] },
};
export const TEMPLATES = [
  T({ id: 'bd-signature', name: 'BD316 Signature Music Video', cat: ['foryou', 'lyrics'], signature: true, thumb: 'cut/thumbs/bd-signature.jpg', desc: 'Learned from your official videos: verse long takes, faster chorus with solarize hits, B-roll in the break, title card, yellow lyric line on every line. Full song, edits in phases.', phases: SIGNATURE_PHASES, maxLen: 600, fullSong: true, aspect: '16:9', filter: 'bd-night', zoom: 'push', titleCard: true, lyricStyle: 'bd-lyric', sfx: {}, color: ['#f2e85c', '#120018'] }),
  T({ id: 'bd-signature-short', name: 'BD316 Launch Reel', cat: ['foryou', 'beat'], signature: true, thumb: 'cut/thumbs/bd-signature-short.jpg', desc: 'Learned from your launch reels: 13-15 s, very fast cuts, two-line hooks that change every 3 s, song title, lyric line, site line scrolling at the end.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, beats: 1 }, chorus: { ...SIGNATURE_PHASES.chorus, beats: 1 }, intro: { ...SIGNATURE_PHASES.chorus, beats: 1 }, break: { ...SIGNATURE_PHASES.chorus, beats: 1 }, outro: { ...SIGNATURE_PHASES.chorus, beats: 1 } }, maxLen: 14, pickSection: 'chorus', filter: 'bd-teal', zoom: 'punch', hookStyle: 'bd-hook', hooks: ['When your prayers need distortion', 'Faith doesn\'t have to whisper.'], songTitle: true, siteLine: 'bleedingdebts316.com', lyricStyle: 'bd-lyric', sfx: {}, color: ['#5ff0d0', '#3a0a4a'] }),
  T({ id: 'bd-velocity', name: 'Velocity Drop', cat: ['foryou', 'beat'], desc: 'Speed ramps into every bar, zoom punches on the kick, flash on the drop.', beats: 2, speed: 'ramp', fx: ['punch', 'shake', 'flash'], tr: ['zoom', 'whip', 'cut', 'cut'], filter: 'cyber', zoom: 'punch', sfx: { drop: 'bass-drop', cut: 'whoosh', start: 'riser' }, text: { style: 'hook', text: 'BLEEDING DEBTS 316', at: 0, dur: 2.5 }, color: ['#e5383b', '#000'] }),
  T({ id: 'bd-metal-strobe', text: { style: 'glitch', text: "WAIT FOR THE DROP", at: 0, dur: 2.5 }, name: 'Metal Strobe', cat: ['foryou', 'beat'], desc: 'Hard cuts on every beat in the chorus, strobe + RGB split on snares.', beats: 1, fx: ['rgb', 'strobe', 'shake', 'punch'], tr: ['cut', 'glitch', 'flash'], filter: 'noir-red', zoom: 'punch', sfx: { drop: 'impact', cut: 'hit' }, color: ['#fff', '#e5383b'] }),
  T({ id: 'bd-cinematic', name: 'Cinematic Trailer', cat: ['foryou', 'trailer'], desc: 'Slow push-ins, fades to black, big titles, boom on each section.', beats: 4, fx: ['push', 'push', 'vignette'], tr: ['black', 'dissolve', 'cut'], filter: 'teal-orange', zoom: 'push', speed: 1, sfx: { section: 'boom', start: 'riser', cut: 'swoosh' }, text: { style: 'title', text: 'COMING 10.12', at: 0.5, dur: 3 }, aspect: '16:9', color: ['#ffd166', '#000'] }),
  T({ id: 'bd-gold-lyrics', text: { style: 'hook', text: "Headphones on. Trust me.", at: 0, dur: 2.5 }, name: 'Gold Lyrics', cat: ['foryou', 'lyrics'], desc: 'Lyric lines on the bar, gold word pop, soft cuts every 2 bars.', beats: 8, fx: ['push', 'glow'], tr: ['dissolve', 'cut'], filter: 'gold', zoom: 'push', lyrics: true, sfx: {}, color: ['#ffd166', '#111'] }),
  T({ id: 'bd-glitch', name: 'Glitch Hook', cat: ['beat', 'foryou'], desc: 'Datamosh-style glitch transitions, VHS lines, reverse-zoom hits.', beats: 2, fx: ['glitch', 'rgb', 'vhs'], tr: ['glitch', 'cut', 'zoom'], filter: 'cyber', sfx: { cut: 'glitch', drop: 'sub-drop' }, text: { style: 'glitch', text: 'WAIT FOR IT', at: 0, dur: 2 }, color: ['#00e5ff', '#e5383b'] }),
  T({ id: 'bd-worship', name: 'Worship Glow', cat: ['worship', 'foryou'], desc: 'Warm glow, slow dissolves on the downbeat, verse text centred.', beats: 8, fx: ['glow', 'push'], tr: ['dissolve', 'white'], filter: 'warm', zoom: 'push', sfx: { section: 'shimmer' }, text: { style: 'verse', text: 'Psalm 150', at: 0.5, dur: 3.5 }, color: ['#ffd166', '#2a1a00'] }),
  T({ id: 'bd-live', text: { style: 'hook', text: "Turn it up. Then turn it up again.", at: 0, dur: 2.5 }, name: 'Live Show', cat: ['beat', 'vlog'], desc: 'Crowd-energy cuts, camera shake on kicks, red flashes on the snare.', beats: 2, fx: ['shake', 'flash-red', 'punch'], tr: ['cut', 'flash', 'whip'], filter: 'moody', zoom: 'punch', sfx: { drop: 'crowd' }, color: ['#e5383b', '#111'] }),
  T({ id: 'bd-split-beat', text: { style: 'hook', text: "Your playlist needed this.", at: 0, dur: 2.5 }, name: '4-Beat Story', cat: ['beat'], desc: 'One clip per bar, slide transitions, clean look. Works with any song.', beats: 4, fx: ['push'], tr: ['slide', 'slide', 'cut'], filter: 'clean', sfx: { cut: 'swoosh' }, color: ['#fff', '#333'] }),
  T({ id: 'bd-retro', name: 'Retro Tape', cat: ['vlog', 'slideshow'], desc: 'VHS, grain, tape-stop on the last cut, date stamp.', beats: 4, fx: ['vhs', 'grain'], tr: ['dissolve', 'cut'], filter: 'vintage', sfx: { end: 'tape-stop', cut: 'click' }, text: { style: 'stamp', text: 'REC ● BD316', at: 0, dur: 99 }, color: ['#ffb347', '#222'] }),
  T({ id: 'bd-slideshow', text: { style: 'hook', text: "Behind the noise", at: 0, dur: 2.5 }, name: 'Photo Beat Slideshow', cat: ['slideshow'], desc: 'Photos on the beat with Ken Burns motion. Drop 10-40 photos.', beats: 2, fx: ['kenburns'], tr: ['cut', 'zoom', 'dissolve'], filter: 'clean', zoom: 'kenburns', sfx: { cut: 'shutter' }, color: ['#fff', '#e5383b'] }),
  T({ id: 'bd-vlog', name: 'Day in the Band', cat: ['vlog'], desc: 'Longer shots, natural audio kept low under the song, lower third.', beats: 8, fx: ['push'], tr: ['dissolve', 'cut', 'slide'], filter: 'warm', zoom: 'push', keepAudio: 0.35, sfx: {}, text: { style: 'lower', text: 'Bleeding Debts 316', at: 1, dur: 3.5 }, aspect: '9:16', color: ['#ffd166', '#222'] }),
  T({ id: 'bd-youtube', name: 'YouTube Recap 16:9', cat: ['trailer', 'vlog'], desc: 'Landscape recap with chapter-style cuts and title cards.', beats: 8, fx: ['push'], tr: ['dissolve', 'black', 'cut'], filter: 'teal-orange', zoom: 'push', aspect: '16:9', sfx: { section: 'swoosh' }, text: { style: 'title', text: 'RECAP', at: 0.3, dur: 2.5 }, color: ['#fff', '#111'] }),
  T({ id: 'bd-square', name: 'Feed Square 1:1', cat: ['slideshow', 'beat'], desc: 'Square feed post, punchy 2-beat cuts, centred title.', beats: 2, fx: ['punch'], tr: ['cut', 'zoom'], filter: 'cyber', aspect: '1:1', sfx: { cut: 'hit' }, text: { style: 'hook', text: 'NEW MUSIC', at: 0, dur: 2 }, color: ['#e5383b', '#000'] }),
  T({ id: 'bd-hype', name: 'Hype 15s', cat: ['foryou', 'beat'], desc: 'Fifteen seconds, fastest section of the song, every beat a hit.', beats: 1, maxLen: 15, pickSection: 'chorus', fx: ['punch', 'flash', 'shake', 'rgb'], tr: ['cut', 'whip', 'zoom', 'flash'], filter: 'noir-red', speed: 'ramp', sfx: { start: 'riser', drop: 'impact' }, text: { style: 'hook', text: 'TURN IT UP', at: 0, dur: 1.6 }, color: ['#fff', '#e5383b'] }),

  // ---- viral formats (script-driven; text beats on screen, works with photos) ----
  T({ id: 'vf-age-stamps', name: 'Age Stamps Journey', cat: ['viral', 'foryou'], format: true, desc: 'From your Drive "100 viral formats" (#7): age-stamped lines, normal → explosion → new normal. Old/sad photos first, happier ones at the end.', beats: 8, fx: ['kenburns'], tr: ['dissolve'], filter: 'vintage', zoom: 'kenburns', sfx: {}, script: [
    { t: '17: "I don\'t know if this band will ever be more than a dream."' },
    { t: '19: Plays every small stage that says yes' },
    { t: '21: "What if nobody ever listens?"' },
    { t: '23: Realises the songs were never about the crowd size' },
    { t: '25: Writes for the One who gave the music' },
    { t: 'Now: Bleeding Debts 316. Still learning. Still loud.' },
  ], caption: 'For whoever needs to see this tonight. 🤘 #christianmetal #bleedingdebts316', music: 'Emotional build, soft intro', color: ['#ffd166', '#1a1a1a'] }),
  T({ id: 'vf-pov', name: 'POV Hook', cat: ['viral'], format: true, desc: 'One bold POV line on the first frame, then the payoff on the drop.', beats: 2, fx: ['punch'], tr: ['cut', 'flash'], filter: 'moody', sfx: { drop: 'impact' }, script: [
    { t: 'POV: your mum hears the breakdown for the first time', hold: 'untilDrop' },
    { t: '…and asks for it louder', at: 'drop' },
  ], caption: 'Tag the one who needs this breakdown 🔊', color: ['#fff', '#000'] }),
  T({ id: 'vf-nobody-tells', name: 'Things Nobody Tells You', cat: ['viral', 'vlog'], format: true, desc: 'Numbered truths, one per clip, ends on the lesson. Advice format.', beats: 4, fx: ['push'], tr: ['slide', 'cut'], filter: 'clean', sfx: { cut: 'pop' }, script: [
    { t: 'Things nobody tells you about starting a metal band' },
    { t: '1. Your first fans are your family' },
    { t: '2. The van breaks down. Every time.' },
    { t: '3. Practice after day jobs is the real show' },
    { t: '4. Faith keeps you on the road' },
    { t: 'Save this if you play too 🤘' },
  ], caption: 'Which one hit hardest? 👇', color: ['#fff', '#e5383b'] }),
  T({ id: 'vf-before-after', name: 'Before / After', cat: ['viral', 'trailer'], format: true, desc: 'Demo vs final: first half raw, flash, second half graded. Needs 2+ clips.', beats: 4, fx: ['none'], tr: ['flash'], filter: 'cyber', beforeAfter: true, sfx: { drop: 'impact' }, script: [
    { t: 'The demo', at: 0 },
    { t: 'The final mix', at: 'half' },
  ], caption: 'From a phone voice memo to this. 🔥', color: ['#ffd166', '#e5383b'] }),
  T({ id: 'vf-reply', name: 'Reply to Comment', cat: ['viral'], format: true, desc: 'Comment bubble on top, your answer underneath. Opinion format.', beats: 4, fx: ['push'], tr: ['cut'], filter: 'clean', sfx: { start: 'pop' }, script: [
    { t: '"Christian metal isn\'t real metal"', style: 'bubble', hold: 'all' },
    { t: 'Let the breakdown answer.', at: 'drop' },
  ], caption: 'Drop your opinion below 👇', color: ['#fff', '#111'] }),
  T({ id: 'vf-wait-drop', name: 'Wait For The Drop', cat: ['viral', 'beat'], format: true, desc: 'Countdown tension, freeze on the frame before the drop, then chaos.', beats: 2, fx: ['punch', 'shake', 'rgb'], tr: ['cut', 'glitch'], filter: 'noir-red', pickSection: 'drop', sfx: { start: 'riser', drop: 'bass-drop' }, script: [
    { t: 'Wait for it…', hold: 'untilDrop' },
  ], caption: 'Headphones on. 🎧', color: ['#e5383b', '#000'] }),
];

export const findTemplate = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

/** A viral format imported from the PC (parsed from Drive "100 viral formats" .docx) → template. */
export function formatToTemplate(f) {
  const lines = (f.script || []).filter(Boolean).slice(0, 12);
  return T({ id: `vf-${f.id}`, name: f.title || `Format ${f.id}`, cat: ['viral'], format: true, desc: f.notes ? f.notes.slice(0, 160) : 'Imported viral format', beats: 4, fx: ['push'], tr: ['cut', 'dissolve'], filter: 'clean',
    script: [{ t: f.hook || lines[0] || '' }, ...lines.slice(f.hook ? 0 : 1).map((t) => ({ t }))].filter((s) => s.t), caption: f.caption || '', music: f.music || '', color: ['#fff', '#333'] });
}
