// Builds one self-contained page: every real work of the band as a book on a wooden shelf.
// node tools/bookshelf/make.mjs OUT.html   (idea: DIP's guide "What to Build With Claude", project 2)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const S = 'https://bleedingdebts316.com';
const J = (f) => JSON.parse(readFileSync(f, 'utf8'));
const dir = (d) => readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), J(`${d}/${f}`)]);
const lines = {
  'killer-maze': 'Is it a choice if both roads end the same?',
  'insurrexion-mania': 'Do you pray more when you are sure, or when you can’t sleep?',
  'gray-gatz-be': 'Which old lie do you still tell yourself?',
  cornucopium: 'Who told you to be quiet and called it kindness?',
};
const names = { 'killer-maze': 'Killer Maze', 'insurrexion-mania': 'InsurREXion (MANIA)', 'gray-gatz-be': 'Gray Gatz Be', cornucopium: 'cornucopium' };
const yt = { 'killer-maze': 'juXYo7hpjTM', 'insurrexion-mania': '6a5vW-o_RiQ', 'gray-gatz-be': 'eygPifgy1Fg', cornucopium: 'vG2KedemovY' };
const guides = [
  ['christian-metal-from-romania', 'Christian metal from Romania', 'Who we are, what we believe and how we sound.'],
  ['nu-metal-and-groove-metal-from-romania', 'Nu metal from Romania', 'Four songs, under 15 minutes. Which one to play first.'],
  ['metal-about-doubt-and-faith', 'Metal about doubt and faith', 'Heavy songs for people who believe and still have questions.'],
  ['songs-about-breaking-cycles', 'Songs about breaking cycles', 'Two songs about leaving old habits behind.'],
];
const comics = ['The Riff After the Shift', 'Vocals at Midnight', 'Mixing Until Your Ears Quit', 'Take 41', 'The One-Note War', 'Upload Failed', 'Lyrics in the Notes App', 'Refresh, Refresh, Refresh', 'The Evening News'];
const ids = Object.keys(names);
for (const i of ids) if (!dir('src/content/releases').some(([k]) => k === i)) throw new Error(`no release ${i}`);
const books = [
  ...ids.map((i) => ['Song', names[i], lines[i], `${S}/en/music/${i}/`, 'Hear it and read the lyrics']),
  ...ids.map((i) => ['Video', names[i], 'The official video.', `https://www.youtube.com/watch?v=${yt[i]}`, 'Watch on YouTube']),
  ...guides.map(([i, n, l]) => ['Guide', n, l, `${S}/en/guides/${i}/`, 'Read the guide']),
  ...comics.map((n, i) => ['Comic', n, `The Struggle, episode ${i + 1}. The joke is on us.`, `${S}/comic/ep-${i + 1}/`, 'Read the episode']),
].map(([type, name, line, url, go]) => ({ type, name, line, url, go }));
const F = 'node_modules/@fontsource-variable/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-wght-normal.woff2';
const font = readFileSync(F).toString('base64');
const html = readFileSync(new URL('./shelf.html', import.meta.url), 'utf8').replace('/*BOOKS*/[]', () => JSON.stringify(books)).replace('FONT64', () => font);
writeFileSync(process.argv[2] || 'shelf-out.html', html);
console.log(books.length, 'books');
