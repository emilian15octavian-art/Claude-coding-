/**
 * "Bleeding Debts 316: The Struggle" — a weekly photo-comic (manga/fumetti style) about what it takes two guys with day
 * jobs to make metal: writing, recording, mixing, filming, arguing, uploading. Full episodes live on the site (/comic/);
 * the 📅 Promoter posts a sneak peek (cover + first two panels + "read it on the site") every Friday evening.
 * Panels are rendered at build time by src/pages/comics/[panel].jpg.ts from the band's REAL photos (Mr. D.I.P.) and
 * RUSH as a black silhouette from his avatar (he stays mysterious: never a face; when emotional, his face becomes a
 * cat-meme neko reaction), plus Mr. D.O.M., the
 * site's AI mascot, who comments on the chaos in one panel per episode.
 * It is a comic: situations are dramatised band life, not reports of real events; no invented numbers or claims.
 * Rhythm since 23 Dec 2026 (DIP): at least one new episode a month, satire of the news and of band life. Linked from the
 * menu, the home page, About and the gallery (until then no page linked to it).
 */
export type Panel =
  // fx (Mr. D.I.P., shonen-manga staging): focus = radial focus lines + dutch tilt + heavier ink; vein = anger mark;
  // sweat = sweat drop. Omitted: chosen from the line (a shout gets focus lines). cameo: Mr. D.O.M. pops into the corner
  // as the manga animal sidekick with a tiny reaction ("!?", "…", "♪").
  | { kind: 'photo'; photo: string; caption?: string; bubble?: string; fx?: 'focus' | 'vein' | 'sweat' | 'none'; cameo?: string }
  | { kind: 'rush'; caption?: string; bubble: string; cat?: 'deadpan' | 'cry' | 'shock' | 'smug' | 'love' } // RUSH answers in cat memes when emotional
  | { kind: 'sfx'; photo: string; sfx: string; caption?: string }
  | { kind: 'news'; headline: string; ticker: string; bubble: string } // the evening news: Mr. D.O.M. at the desk, headline bar and ticker
  | { kind: 'dom'; caption?: string; bubble: string }; // Mr. D.O.M., the site's cheeky AI mascot
// date: the day the episode came out. scripts/checks/content.mjs reports when the newest one is older than a month.
export type Episode = { n: number; title: string; logline: string; date?: string; panels: Panel[] };

export const SERIES = 'BLEEDING DEBTS 316: THE STRUGGLE';

export const EPISODES: Episode[] = [
  { n: 1, title: 'The Riff After the Shift', logline: 'Ten hours of day job. One riff. Zero energy. Guess who wins.', panels: [
    { kind: 'photo', photo: 'bd316-53.jpg', caption: '6:47 PM. The day job is finally over.', bubble: 'One riff. Just one riff tonight.' },
    { kind: 'photo', photo: 'bd316-42.jpg', caption: 'Five hours later.', bubble: 'RUSH. RUSH! Listen to this!' },
    { kind: 'rush', caption: 'From the dark, behind the desk…', bubble: '…that is the same riff as last week.' },
    { kind: 'photo', photo: 'bd316-31.jpg', bubble: 'Yes. But now it is in drop C.', fx: 'sweat', cameo: '…' },
    { kind: 'rush', bubble: '…record it.', cat: 'love' },
    { kind: 'dom', bubble: 'I saved it on the website. Riff version 1 of many.' },
  ] },
  { n: 2, title: 'Vocals at Midnight', logline: 'The neighbours are asleep. The vocalist is not.', panels: [
    { kind: 'photo', photo: 'bd316-23.jpg', caption: '00:04. Everyone on the street is asleep.', bubble: 'Perfect time for a scream take.' },
    { kind: 'sfx', photo: 'bd316-40.jpg', sfx: 'AAAAAAARGH!' },
    { kind: 'rush', bubble: 'Again. You were flat on the "argh".', cat: 'deadpan' },
    { kind: 'photo', photo: 'bd316-27.jpg', bubble: 'How is a scream FLAT?!', cameo: '!?' },
    { kind: 'rush', bubble: 'Take 2. Quieter. The dog next door is harmonising.' },
    { kind: 'dom', bubble: 'Fun fact: nobody has ever tuned a scream. Not even RUSH.' },
  ] },
  { n: 3, title: 'Mixing Until Your Ears Quit', logline: 'Version 37 sounds exactly like version 4. Nobody says it out loud.', panels: [
    { kind: 'rush', caption: '3:12 AM. The mixing desk glows.', bubble: 'Mix version 37. Final. Really final.' },
    { kind: 'photo', photo: 'bd316-26.jpg', bubble: 'Can the guitars be… more?' },
    { kind: 'rush', bubble: 'More what.', cat: 'deadpan' },
    { kind: 'photo', photo: 'bd316-35.jpg', bubble: 'Just… more. You know. MORE.', cameo: '…' },
    { kind: 'rush', bubble: '…version 38 it is.' },
    { kind: 'dom', bubble: 'I compared version 37 and 38. They are the same file.' },
  ] },
  { n: 4, title: 'Take 41', logline: 'A 15-second reel. 41 takes. One working phone stand.', panels: [
    { kind: 'photo', photo: 'bd316-46.jpg', caption: 'Filming a 15-second reel.', bubble: 'Okay. Take one. Look natural.' },
    { kind: 'photo', photo: 'bd316-43.jpg', caption: 'Take 12. The sun moved.', bubble: 'Is the light ok?' },
    { kind: 'sfx', photo: 'bd316-51.jpg', sfx: 'CLATTER!', caption: 'Take 27. The phone stand gave up.' },
    { kind: 'photo', photo: 'bd316-49.jpg', caption: 'Take 41.', bubble: 'THAT one. That is the one.', cameo: '!!' },
    { kind: 'rush', bubble: 'You had your eyes closed the whole time.', cat: 'smug' },
    { kind: 'dom', bubble: 'Pro tip: open your eyes for take 42.' },
  ] },
  { n: 5, title: 'The One-Note War', logline: 'One note. Two opinions. Zero surrender.', panels: [
    { kind: 'photo', photo: 'bd316-34.jpg', bubble: 'The last note of the chorus should go UP.' },
    { kind: 'rush', bubble: 'Down.' },
    { kind: 'photo', photo: 'bd316-22.jpg', bubble: 'UP. It is a chorus about HOPE.', fx: 'vein', cameo: '!?' },
    { kind: 'rush', bubble: 'It is a chorus about debt. Down.', cat: 'smug' },
    { kind: 'photo', photo: 'bd316-56.jpg', caption: 'Two hours later, they kept both.', bubble: 'Harmony. We are geniuses.' },
    { kind: 'dom', bubble: 'I suggested a key change. They both sent me back to the website.' },
  ] },
  { n: 6, title: 'Upload Failed', logline: 'The song is done. The internet has other plans.', panels: [
    { kind: 'photo', photo: 'bd316-60.jpg', caption: 'Release night.', bubble: 'Uploading… 98%…' },
    { kind: 'sfx', photo: 'bd316-24.jpg', sfx: 'UPLOAD FAILED.' },
    { kind: 'photo', photo: 'bd316-53.jpg', bubble: 'Why does the internet hate metal?', fx: 'vein', cameo: '…' },
    { kind: 'rush', bubble: 'You named the file "final_FINAL_v3_REAL (2).wav".', cat: 'shock' },
    { kind: 'photo', photo: 'bd316-31.jpg', bubble: 'That is a professional name.' },
    { kind: 'dom', bubble: 'Rename it "song.wav". I believe in you.' },
  ] },
  { n: 7, title: 'Lyrics in the Notes App', logline: 'Masterpieces written between a grocery list and a reminder to pay the bills.', panels: [
    { kind: 'photo', photo: 'bd316-30.jpg', caption: 'The notes app. Where lyrics are born.', bubble: 'Verse two: "the light still finds the cracks"…' },
    { kind: 'photo', photo: 'bd316-32.jpg', caption: 'Directly below it:', bubble: '"…milk, eggs, pay the electricity."' },
    { kind: 'rush', bubble: 'Is "pay the electricity" the bridge?' },
    { kind: 'photo', photo: 'bd316-33.jpg', bubble: 'It could be. It is very heavy.', fx: 'sweat', cameo: '♪' },
    { kind: 'rush', bubble: 'It is in the name of the band, technically.', cat: 'smug' },
    { kind: 'dom', bubble: 'Reminder: pay the electricity. Also, nice bridge.' },
  ] },
  { n: 8, title: 'Refresh, Refresh, Refresh', logline: 'The song is out. Now the hardest part: waiting.', panels: [
    { kind: 'photo', photo: 'bd316-61.jpg', caption: 'The song is out.', bubble: 'Okay. I will not check the comments.' },
    { kind: 'photo', photo: 'bd316-58.jpg', caption: '40 seconds later.', bubble: 'Just one check.', fx: 'sweat', cameo: '…' },
    { kind: 'rush', bubble: 'You refreshed the page while I said this sentence.' },
    { kind: 'photo', photo: 'bd316-41.jpg', caption: 'The comment he hopes for:', bubble: '"This one got me through my week."' },
    { kind: 'rush', caption: 'Even the dark goes quiet for a second.', bubble: '…okay. That is why we do it.', cat: 'cry' },
    { kind: 'dom', bubble: 'Ask me anything on the site. I read every message too.' },
  ] },
  { n: 9, title: 'The Evening News', logline: 'The world ends every evening at seven. The rent is still due on the first.', date: '2026-12-23', panels: [
    { kind: 'news', headline: 'The world is ending', ticker: 'AGAIN · AS IT DID YESTERDAY · WEATHER AFTER THE BREAK · AGAIN', bubble: 'Good evening. I am a monkey, and this is the news.' },
    { kind: 'photo', photo: 'bd316-23.jpg', caption: 'Meanwhile, live from a roof.', bubble: 'I said this in a song in JULY!', fx: 'vein', cameo: '!?' },
    { kind: 'news', headline: 'Experts: the maze has no exit', ticker: 'NO PARKING EITHER · EXPERTS REFUSE TO LEAVE · EXPERTS ARE ALSO LOST', bubble: 'We asked three experts. They asked us for directions.' },
    { kind: 'rush', caption: 'Somewhere behind the desk…', bubble: 'Turn it off. The kick drum is too loud and so is the world.', cat: 'deadpan' },
    { kind: 'photo', photo: 'bd316-27.jpg', bubble: 'But what if this time they are right?', fx: 'sweat', cameo: '…' },
    { kind: 'rush', bubble: 'Then we finish the mix tonight.', cat: 'smug' },
    { kind: 'news', headline: 'Scars lose final word', ticker: 'SOURCES CONFIRM: THE DEBT WAS TOO HEAVY TO CARRY ALONE · GOOD NIGHT', bubble: 'And now, something true. Good night.' },
  ] },
];

// Panel files: ep{n}-0 (cover), ep{n}-1..N (story), ep{n}-end ("next week" end card), ep{n}-peek (sneak-peek end card)
export const panelIds = (e: Episode) => [`ep${e.n}-0`, ...e.panels.map((_, i) => `ep${e.n}-${i + 1}`), `ep${e.n}-end`, `ep${e.n}-peek`];
export const comicIndex = () => EPISODES.map((e) => ({
  n: e.n, title: e.title, logline: e.logline, page: `/comic/ep-${e.n}/`,
  panels: [`/comics/ep${e.n}-0.jpg`, ...e.panels.map((_, i) => `/comics/ep${e.n}-${i + 1}.jpg`), `/comics/ep${e.n}-end.jpg`],
  peek: [`/comics/ep${e.n}-0.jpg`, `/comics/ep${e.n}-1.jpg`, `/comics/ep${e.n}-2.jpg`, `/comics/ep${e.n}-peek.jpg`],
}));
// Alt text for each panel (who says what), used on the site
export const panelAlt = (e: Episode, i: number) => {
  const p = e.panels[i];
  const who = p.kind === 'rush' ? 'RUSH, a mysterious silhouette in headphones and a straw hat behind the mixing desk' : p.kind === 'news' ? `Evening news, headline "${p.headline}". Mr. D.O.M., a monkey at the news desk,` : p.kind === 'dom' ? 'Mr. D.O.M., the website\'s cartoon mascot,' : 'Mr. D.I.P., the vocalist, drawn in black-and-white comic ink';
  const say = p.kind === 'sfx' ? `Sound effect: "${p.sfx}"` : `says: "${p.bubble}"`;
  return `Panel ${i + 1}: ${'caption' in p && p.caption ? `${p.caption} ` : ''}${who} ${say}`;
};
