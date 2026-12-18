// Built-in templates. An edit template says HOW to cut (beats per cut, effects, transitions, filter,
// text, SFX); a viral format also carries a script (hook + text beats) and works with photos or clips.
// Templates are data: the auto-editor (autoedit.js) turns one + your media + a song into a timeline.

export const CATEGORIES = [
  { id: 'foryou', name: 'For you' },
  { id: 'beat', name: 'Beat sync' },
  { id: 'viral', name: 'Viral formats' },
  { id: 'capcut', name: 'CapCut-style' },
  { id: 'lipsync', name: 'Lip-sync' },
  { id: 'long', name: 'Long-form 5-10 min' },
  { id: 'director', name: 'Director styles' },
  { id: 'lab', name: 'Template Lab' },
  { id: 'clips', name: 'Clipper / talk' },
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

  // ---- v3: lip-sync (uses takes synced to the song: their own sound, mouth or movement) ----
  T({ id: 'ls-performance', name: 'Lip-Sync Performance', cat: ['lipsync', 'foryou'], lipsync: true, desc: 'Every vocal line on a take that is in sync with the song: long shots in the verse, faster in the chorus, B-roll only where nobody sings.', phases: { intro: { beats: 8, role: 'broll', tr: ['dissolve'] }, verse: { beats: 8, role: 'perf', tr: ['cut'], fx: ['push'] }, chorus: { beats: 4, role: 'perf', tr: ['cut', 'flash'], fx: ['punch', 'flash'] }, drop: { beats: 2, role: 'perf', tr: ['cut', 'flash'], fx: ['punch', 'shake'] }, solo: { beats: 4, role: 'perf', tr: ['cut', 'whip'], fx: ['rgb'] }, break: { beats: 8, role: 'broll', tr: ['dissolve'] }, outro: { beats: 8, role: 'broll', tr: ['black'] } }, fullSong: true, maxLen: 600, filter: 'bd-night', text: null, sfx: {}, color: ['#ffd166', '#000'] }),
  T({ id: 'ls-one-take', name: 'One-Take Lip Sync', cat: ['lipsync'], lipsync: true, desc: 'Few cuts, long takes in sync with the song: for a live-feel vocal video.', beats: 16, fx: ['push'], tr: ['cut', 'dissolve'], filter: 'moody', maxLen: 60, text: { style: 'hook', text: 'Live. No tricks.', at: 0, dur: 2.2 }, color: ['#fff', '#000'] }),
  T({ id: 'ls-chorus-cut', name: 'Chorus Lip-Sync Reel', cat: ['lipsync', 'beat'], lipsync: true, desc: 'The chorus only, 9:16, in sync, a cut every bar with zoom punches on the downbeat.', beats: 4, maxLen: 30, pickSection: 'chorus', fx: ['punch', 'flash'], tr: ['cut', 'flash'], filter: 'noir-red', text: { style: 'hook', text: 'Sing it back 🎤', at: 0, dur: 2 }, color: ['#fff', '#e5383b'] }),

  // ---- v3: CapCut-style edits (our own designs: speed ramps, zoom pops, flashes on the beat) ----
  T({ id: 'cc-velocity', name: 'Velocity Edit', cat: ['capcut', 'beat'], desc: 'Fast-slow-fast speed ramp into every cut, shake on the kick, white flash on the drop.', beats: 2, speed: 'ramp', fx: ['shake', 'flash', 'punch'], tr: ['cut', 'flash', 'zoom'], filter: 'teal-orange', sfx: { drop: 'impact' }, maxLen: 20, text: { style: 'hook', text: 'Watch the switch', at: 0, dur: 1.8 }, color: ['#fff', '#000'] }),
  T({ id: 'cc-smooth-slowmo', name: 'Smooth Slow-Mo', cat: ['capcut'], desc: 'Half-speed shots that land on the beat, soft blur transitions, warm glow.', beats: 4, speed: 0.5, fx: ['glow', 'push'], tr: ['blur', 'dissolve'], filter: 'warm', maxLen: 30, text: { style: 'hook', text: 'Slow it down', at: 0, dur: 2 }, color: ['#ffd166', '#000'] }),
  T({ id: 'cc-zoom-pop', name: '3D Zoom Pop', cat: ['capcut', 'beat'], desc: 'Zoom-through transitions and a zoom punch on every beat.', beats: 2, fx: ['punch'], zoom: 'push', tr: ['zoom', 'zoom', 'cut'], filter: 'clean', maxLen: 20, text: { style: 'hook', text: 'Wait for it', at: 0, dur: 1.6 }, color: ['#fff', '#000'] }),
  T({ id: 'cc-flash-warning', name: 'Flash Warning', cat: ['capcut', 'beat'], desc: 'Strobe and white flashes on every hit (photosensitivity warning shown first).', beats: 1, fx: ['strobe', 'flash', 'shake'], tr: ['flash', 'cut'], filter: 'noir-red', maxLen: 15, text: { style: 'glitch', text: '⚠ FLASHING LIGHTS', at: 0, dur: 1.6 }, color: ['#fff', '#e5383b'] }),
  T({ id: 'cc-glitch-pop', name: 'Glitch Pop', cat: ['capcut'], desc: 'RGB split and glitch cuts on the snare, VHS between sections.', beats: 2, fx: ['rgb', 'glitch', 'vhs'], tr: ['glitch', 'cut'], filter: 'cyber', maxLen: 20, text: { style: 'glitch', text: 'SIGNAL LOST', at: 0, dur: 1.8 }, color: ['#0ff', '#000'] }),
  T({ id: 'cc-photo-dump', name: 'Photo Dump', cat: ['capcut', 'slideshow'], desc: 'A photo on every beat with a small zoom, title on top. Works with photos only.', beats: 1, fx: ['kenburns'], zoom: 'kenburns', tr: ['cut'], filter: 'warm', maxLen: 15, text: { style: 'hook', text: 'Photo dump 📸', at: 0, dur: 2 }, color: ['#fff', '#000'] }),
  T({ id: 'cc-bw-red', name: 'Black & Red Breakdown', cat: ['capcut', 'beat'], desc: 'Black and white with red flashes, shake on the breakdown.', beats: 2, fx: ['shake', 'flash', 'punch'], tr: ['cut', 'flash', 'whip'], filter: 'noir-red', pickSection: 'drop', maxLen: 20, text: { style: 'glitch', text: 'BREAKDOWN', at: 0, dur: 1.6 }, color: ['#fff', '#e5383b'] }),
  T({ id: 'cc-lyric-type', name: 'Lyric Typewriter', cat: ['capcut', 'lyrics'], desc: 'Lyrics typed word by word in the centre over slow cuts.', beats: 8, fx: ['push', 'vignette'], tr: ['dissolve'], filter: 'moody', maxLen: 40, lyricStyle: 'verse', text: { style: 'hook', text: 'Read along', at: 0, dur: 2 }, color: ['#fff', '#000'] }),
  T({ id: 'cc-album-teaser', name: 'Album Teaser', cat: ['capcut', 'trailer'], desc: 'Dark trailer: fades to black, title cards, boom on each section.', beats: 8, fx: ['vignette', 'push'], tr: ['black', 'dissolve'], filter: 'bd-night', sfx: { start: 'riser', drop: 'impact' }, maxLen: 30, text: { style: 'title', text: 'COMING SOON', at: 0, dur: 2.5 }, color: ['#ffd166', '#000'] }),

  // ---- v4: long-form (5-10 min, 16:9). Look Arc grades each song section with a LUT mood from
  // your Drive packs; the SFX Director gives every sound a job; Pro titles use the motion of your
  // DaVinci "Plugin Titles" pack; chapters become cards + a YouTube chapter list.
  T({ id: 'lf-music-video', name: 'Full Music Video (Look Arc)', cat: ['long', 'foryou'], desc: 'The whole song, 16:9, in phases like your official videos, a different LUT mood per section from your packs, risers into every chorus, Pro title card.', phases: SIGNATURE_PHASES, maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'signature', sfxArc: 'subtle', proTitle: 0, lyricStyle: 'bd-lyric', color: ['#e5383b', '#120018'] }),
  T({ id: 'lf-live-set', name: 'Live Set / Concert', cat: ['long', 'vlog'], desc: 'A 5-10 min live cut: the crowd sound is kept, camera shake on kicks, film grade, chapter cards per song part.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, broll: 0.1 } }, maxLen: 900, fullSong: true, aspect: '16:9', keepAudio: 0.35, zoom: 'push', lookArc: 'film', sfxArc: 'subtle', proTitle: 11, chapters: true, color: ['#ffd166', '#111'] }),
  T({ id: 'lf-documentary', name: 'Band Documentary', cat: ['long', 'vlog'], desc: 'Talking parts keep their voice, long takes, clean grade, Pro chapter cards and a chapter list for YouTube.', beats: 16, keepAudio: 1, maxLen: 900, fullSong: true, aspect: '16:9', fx: ['push', 'vignette'], tr: ['dissolve', 'cut', 'black'], zoom: 'push', lookArc: 'clean', sfxArc: 'subtle', proTitle: 19, chapters: true, color: ['#fff', '#222'] }),
  T({ id: 'lf-lyric-video', name: 'Full Lyric Video', cat: ['long', 'lyrics'], desc: 'Whole song with every lyric line, slow cuts, throwback grade from your Retro/Vintage packs, Pro title open.', beats: 8, maxLen: 900, fullSong: true, aspect: '16:9', fx: ['push', 'grain', 'vignette'], tr: ['dissolve', 'black'], zoom: 'push', lookArc: 'vintage', sfxArc: 'subtle', proTitle: 3, lyricStyle: 'lyric', color: ['#ffd166', '#2a1a0a'] }),
  // ---- v5: Director Styles (long form). Each is an editing grammar from standard music-video craft,
  // not a copy of any video: shot-size variety, cut on action, establish-then-go-in, singer on the vocal,
  // breathing holds and a final-chorus escalation. See docs/STUDIO_EDITING_GRAMMAR.md. ----
  T({ id: 'ds-performance', name: 'Director: Performance Classic', cat: ['director', 'long', 'foryou'], desc: 'The band carries it: wide to establish each part, close-ups on the vocal, cut on movement, the last chorus cuts twice as fast.', phases: SIGNATURE_PHASES, grammar: 'classic', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'signature', sfxArc: 'subtle', proTitle: 0, lyricStyle: 'bd-lyric', color: ['#e5383b', '#000'] }),
  T({ id: 'ds-narrative', name: 'Director: Story Intercut', cat: ['director', 'long'], desc: 'A story told in B-roll through the verses, the band takes over in the choruses. Fades between story beats.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, broll: 0.7, tr: ['dissolve', 'cut'] }, chorus: { ...SIGNATURE_PHASES.chorus, broll: 0.2 } }, grammar: 'narrative', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'film', sfxArc: 'subtle', proTitle: 7, lyricStyle: 'bd-lyric', color: ['#ffd166', '#1a1208'] }),
  T({ id: 'ds-oner', name: 'Director: One-Take Feel', cat: ['director', 'long'], desc: 'Very long takes with a slow push, hardly any cuts: the performance has to breathe.', beats: 32, grammar: 'oner', energyCuts: false, fx: ['push', 'vignette'], tr: ['dissolve', 'cut'], maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'clean', proTitle: 19, lyricStyle: 'bd-lyric', color: ['#fff', '#111'] }),
  T({ id: 'ds-montage', name: 'Director: Rhythm Montage', cat: ['director', 'long', 'beat'], desc: 'Cuts locked to the drums, matched on motion, every bar a new angle; flashes on the drops.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, beats: 2 }, chorus: { ...SIGNATURE_PHASES.chorus, beats: 1 } }, grammar: 'montage', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'punch', lookArc: 'cyber', sfxArc: 'subtle', proTitle: 16, lyricStyle: 'bd-lyric', color: ['#00e5ff', '#000'] }),
  T({ id: 'ds-slowburn', name: 'Director: Cinematic Slow Burn', cat: ['director', 'long', 'trailer'], desc: 'Starts wide, slow and dark, tightens and speeds up all the way to an explosive last chorus.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, beats: 8 }, chorus: { ...SIGNATURE_PHASES.chorus, beats: 4 } }, grammar: 'slowburn', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'film', sfxArc: 'subtle', proTitle: 3, lyricStyle: 'bd-lyric', color: ['#ffd166', '#000'] }),
  T({ id: 'ds-live', name: 'Director: Live Concert Film', cat: ['director', 'long', 'vlog'], desc: 'Wide crowd, mid band, close singer, in that rhythm; the room sound is kept; shake on kicks.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, broll: 0.1 } }, grammar: 'live', keepAudio: 0.3, maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'punch', lookArc: 'film', sfxArc: 'subtle', proTitle: 11, chapters: true, color: ['#ffd166', '#111'] }),
  T({ id: 'ds-lyric', name: 'Director: Lyric-Led', cat: ['director', 'long', 'lyrics'], desc: 'The words lead: close on the singer while a line is sung, wide and B-roll between lines, every line on screen.', phases: SIGNATURE_PHASES, grammar: 'lyric', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'signature', sfxArc: 'subtle', proTitle: 3, lyricStyle: 'bd-lyric', color: ['#f2e85c', '#120018'] }),
  T({ id: 'ds-energy', name: 'Director: Metal Energy', cat: ['director', 'long', 'beat'], desc: 'Heavy-music grammar: hard cuts on kicks, strobes and RGB on snares, shaking close-ups in the chorus.', phases: { ...SIGNATURE_PHASES, chorus: { ...SIGNATURE_PHASES.chorus, beats: 1, fx: ['rgb', 'strobe', 'shake', 'punch', 'flash'] } }, grammar: 'energy', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'punch', lookArc: 'cyber', sfxArc: 'subtle', proTitle: 16, lyricStyle: 'bd-lyric', color: ['#fff', '#e5383b'] }),
  T({ id: 'ds-vhs', name: 'Director: Found Footage VHS', cat: ['director', 'long', 'vlog'], desc: 'Tape look, handheld energy, date stamp, dissolves like a home video found years later.', beats: 4, grammar: 'vhs', fx: ['vhs', 'grain', 'push'], tr: ['dissolve', 'cut', 'black'], maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'vintage', sfxArc: 'subtle', text: { style: 'stamp', text: 'REC ● BD316', at: 0, dur: 99 }, lyricStyle: 'bd-lyric', color: ['#ffb347', '#222'] }),
  T({ id: 'ds-epic', name: 'Director: Epic Build', cat: ['director', 'long', 'worship'], desc: 'Shot sizes walk from wide to close across the whole song; holds get shorter each section; the end is the biggest moment.', phases: SIGNATURE_PHASES, grammar: 'epic', maxLen: 900, fullSong: true, aspect: '16:9', zoom: 'push', lookArc: 'signature', sfxArc: 'subtle', proTitle: 0, lyricStyle: 'bd-lyric', color: ['#ffd166', '#2a0000'] }),
  // ---- v5: retention shorts (hook by 1 s, a change every 3 s, open loop -> payoff, loop seam) ----
  T({ id: 'rt-loop', name: 'Retention Loop 9s', cat: ['foryou', 'viral', 'beat'], desc: 'Built to be replayed: hook in the first second, payoff on the drop, the end flows straight into the start.', beats: 1, maxLen: 9, pickSection: 'chorus', grammar: 'montage', fx: ['punch', 'flash', 'rgb'], tr: ['cut', 'whip', 'cut'], zoom: 'punch', lookArc: 'cyber', sfxArc: 'normal', retention: true, hooks: ['Wait for the drop.'], color: ['#e5383b', '#000'] }),
  T({ id: 'rt-curiosity', name: 'Curiosity Gap 20s', cat: ['foryou', 'viral'], desc: 'Opens a question in the first second ("wait for it"), keeps changing every 2-3 s, answers it on the drop.', phases: { ...SIGNATURE_PHASES, verse: { ...SIGNATURE_PHASES.verse, beats: 2 }, intro: { ...SIGNATURE_PHASES.chorus, beats: 2 } }, maxLen: 20, pickSection: 'chorus', grammar: 'classic', zoom: 'punch', lookArc: 'signature', sfxArc: 'normal', retention: true, openLoop: 'the drop at the end ↓', hooks: ['Christian metal. From Romania.'], color: ['#ffd166', '#120018'] }),
  T({ id: 'rt-lyric-hook', name: 'Lyric Hook Short', cat: ['foryou', 'lyrics', 'viral'], desc: 'The strongest lyric line as the hook, every word lighting up as it is sung, a change every 2 s, loops clean.', beats: 2, maxLen: 15, pickSection: 'chorus', grammar: 'lyric', fx: ['punch', 'glow'], tr: ['cut', 'dissolve'], zoom: 'push', lookArc: 'signature', retention: true, lyricStyle: 'lyric', color: ['#f2e85c', '#000'] }),
  // ---- v4: arc showcase shorts ----
  T({ id: 'arc-cyber-drop', name: 'Cyber Drop (LUT arc)', cat: ['beat', 'foryou'], desc: 'Moody verse, Ultra Cyber chorus, thermal flashes on the drop; risers + impacts from your SFX pack.', beats: 2, maxLen: 20, pickSection: 'chorus', fx: ['punch', 'shake', 'rgb'], tr: ['cut', 'glitch', 'zoom', 'whip'], zoom: 'punch', lookArc: 'cyber', sfxArc: 'heavy', proTitle: 16, color: ['#00e5ff', '#120018'] }),
  T({ id: 'arc-film-trailer', name: 'Film Trailer (LUT arc)', cat: ['trailer'], desc: 'IMDB/Cinematic looks per section, reverse swells into each part, 3D flip title.', beats: 4, maxLen: 45, fx: ['push', 'vignette', 'flash'], tr: ['black', 'dissolve', 'whip'], zoom: 'push', lookArc: 'film', sfxArc: 'normal', proTitle: 7, color: ['#ffd166', '#000'] }),

  // ---- v3: Clipper and talk (long video in, shorts out; the clip's own voice is kept) ----
  T({ id: 'cl-talk', name: 'Talk / Podcast Clip', cat: ['clips', 'vlog'], desc: 'The clip keeps its own voice; big captions, a slow push-in, no music cuts.', beats: 16, keepAudio: 1, fx: ['push'], tr: ['cut'], filter: 'clean', maxLen: 60, text: { style: 'hook', text: 'Listen to this', at: 0, dur: 2 }, color: ['#fff', '#000'] }),
  T({ id: 'cl-live-highlights', name: 'Live Set Highlights', cat: ['clips', 'beat'], desc: 'The loudest moments of a live set, with the crowd sound kept.', beats: 8, keepAudio: 1, fx: ['punch', 'shake'], tr: ['cut', 'flash'], filter: 'bd-teal', maxLen: 45, text: { style: 'hook', text: 'Live 🔥', at: 0, dur: 1.8 }, color: ['#fff', '#e5383b'] }),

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
