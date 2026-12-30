// Builds the question journal PDF (A5, one question a page). Run: node tools/products/journal/make.mjs OUT.pdf
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2]; if (!out) throw new Error('give an output file');
const d = JSON.parse(readFileSync(new URL('./questions.json', import.meta.url)));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
let n = 0, missing = 0;
const page = (cls, h) => `<section class="${cls}">${h}</section>`;
const ask = (q, line, song) => page('q', `<p class="n">${++n}</p>${line ? `<blockquote>${line.split('|').map(esc).join('<br>')}<cite>${esc(song)}</cite></blockquote>` : ''}<h2>${esc(q)}</h2><div class="lines">${'<i></i>'.repeat(line ? 11 : 14)}</div>`);
let h = page('cover', `<p>Bleeding Debts 316</p><h1>${esc(d.title)}</h1><p class="sub">${esc(d.sub)}</p>`);
h += page('text', `<h2>Before you write</h2><p>We wrote four songs because we couldn't answer these questions either.</p><p>There are no right answers here. Nobody will check. Play the song, read the line, and write what comes first.</p><p>Skip a page if it is too much today. It will wait.</p><p>You don't have to believe what we believe to use this.</p><p class="small">This is a journal, not medical help. If the dark gets too heavy, please talk to a person. You can find a free helpline for your country at findahelpline.com.</p>`);
for (const s of d.songs) {
  const lyr = readFileSync(new URL(`../../../content-lyrics/${s.file}.txt`, import.meta.url), 'utf8').split('\n').map((l) => l.trim());
  h += page('song', `<h1>${esc(s.title)}</h1><p>${esc(s.about)}</p>`);
  for (const [line, q] of s.q) {
    for (const part of line.split('|')) if (!lyr.some((l) => l === part || l.endsWith(part))) { console.error('NOT IN LYRICS:', s.title, part); missing++; }
    h += ask(q, line, s.title);
  }
}
h += page('song', '<h1>And now, without a song</h1><p>Four more. These are only yours.</p>');
for (const q of d.last) h += ask(q);
h += page('text end', '<h2>One more thing</h2><p>If one of these questions stayed with you, send us the question, not the answer.</p><p>We read them ourselves. The next song has to start somewhere.</p><p><strong>bleedingdebts316.com</strong></p>');
if (missing || n !== 20) { console.error('stopped', { missing, n }); process.exit(1); }
const font = (f) => `data:font/ttf;base64,${readFileSync(f).toString('base64')}`;
const css = `@page{size:148mm 210mm;margin:0}*{box-sizing:border-box;margin:0}
${process.env.DISPLAY_FONT ? `@font-face{font-family:D;src:url(${font(process.env.DISPLAY_FONT)})}` : ''}
body{font:11.5pt/1.55 Georgia,'Liberation Serif',serif;color:#141212}
section{width:148mm;height:210mm;padding:18mm 16mm;page-break-after:always;overflow:hidden;position:relative;display:flex;flex-direction:column}
h1,h2,.n{font-family:D,Impact,sans-serif;font-weight:400;text-wrap:balance}
.cover,.song{background:#120d0d;color:#f3ece6;justify-content:flex-end}
.cover h1{font-size:44pt;line-height:1.08;text-transform:uppercase;margin:6mm 0}.cover p{letter-spacing:.04em}.cover:before,.song:before{content:"";width:22mm;height:3mm;background:#c21a1a;margin-bottom:auto}
.song h1{font-size:34pt;line-height:1.1;margin-bottom:5mm}.song p{font-size:14pt}
.q .n{color:#c21a1a;font-size:20pt}.q h2{font:700 17pt/1.35 Georgia,'Liberation Serif',serif;margin:6mm 0 4mm}
blockquote{border-left:1.2mm solid #c21a1a;padding-left:5mm;margin-top:4mm;font-style:italic;font-size:13pt}cite{display:block;font:9.5pt sans-serif;color:#6a5f5a;margin-top:1.5mm}
.lines{flex:1;display:flex;flex-direction:column;justify-content:space-between;padding-bottom:4mm}.lines i{border-bottom:.25mm solid #b9afa8;height:9mm}
.text{justify-content:center}.text h2{font-size:26pt;margin-bottom:8mm}.text p{margin-bottom:4.5mm;font-size:12.5pt}.small{font-size:10pt!important;color:#5a504b;margin-top:8mm}`;
const b = await chromium.launch(); const p = await b.newPage();
await p.setContent(`<!doctype html><html lang="en"><title>${esc(d.title)}</title><style>${css}</style><body>${h}</body></html>`);
await p.evaluate(() => document.fonts.ready);
const bad = await p.$$eval('section', (e) => e.filter((x) => x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1).length);
await p.pdf({ path: out, preferCSSPageSize: true, printBackground: true, tagged: true }); await b.close();
console.log(`${n} questions, ${bad} pages too full, all lyric lines found`); process.exit(bad ? 1 : 0);
