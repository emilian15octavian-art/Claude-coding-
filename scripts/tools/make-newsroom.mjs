// The newsroom's pictures, drawn from the band's own art only: Mr. D.O.M. (public/play/dom-full.svg), RUSH's cat faces and
// real photos of Mr. D.I.P. cut out in tools/newsroom/ (no AI faces). Chromium sets the type, so Arabic, Greek and Cyrillic are right.
//   node scripts/tools/make-newsroom.mjs [cards|stickers|memes|gifs] [feast]   (no word = everything) → public/news/
// Texts: cards from src/content/i18n/*.json "xmas" + the daily verse John 1:5, "newyear", and src/data/feasts.ts; stickers and memes below, English and Romanian.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import sharp from 'sharp';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), out = path.join(root, 'public/news');
const only = process.argv[2], one = process.argv[3], want = (k) => !only || only === k;
const b64 = (f, m) => `data:${m};base64,${fs.readFileSync(path.join(root, f)).toString('base64')}`;
const font = (fam, f, range = '') => `@font-face{font-family:${fam};font-weight:1 1000;src:url(${b64(f, 'font/woff2')});${range && `unicode-range:${range}`}}`;
const F = 'node_modules/@fontsource-variable/', S = 'sofia-sans-extra-condensed', C = 'U+0400-04FF', G = 'U+0370-03FF,U+1F00-1FFF', X = 'U+0100-02BA,U+1E00-1EFF';
const css = [font('D', `${F}${S}/files/${S}-latin-wght-normal.woff2`), font('D', `${F}${S}/files/${S}-latin-ext-wght-normal.woff2`, X), font('D', `${F}${S}/files/${S}-cyrillic-wght-normal.woff2`, C), font('D', `${F}${S}/files/${S}-greek-wght-normal.woff2`, G),
  font('N', `${F}nunito/files/nunito-latin-wght-normal.woff2`), font('N', `${F}nunito/files/nunito-latin-ext-wght-normal.woff2`, X), font('N', `${F}nunito/files/nunito-cyrillic-wght-normal.woff2`, C), font('N', `${F}noto-sans/files/noto-sans-greek-wght-normal.woff2`, G),
  `@font-face{font-family:A;font-weight:700 1000;src:url(${b64('src/assets/fonts/noto-sans-arabic-core-700.woff2', 'font/woff2')})}@font-face{font-family:A;font-weight:400;src:url(${b64('src/assets/fonts/noto-sans-arabic-core-400.woff2', 'font/woff2')})}`,
  font('DS', 'src/assets/fonts/display-serbian.woff2', C), ':lang(sr) .d{font-family:DS,D}*{box-sizing:border-box;margin:0}body{font:700 40px/1.35 N,A;color:#f4f0ea}.d{font-family:D,A;font-weight:900;line-height:.9;letter-spacing:-.015em}[dir=rtl] .d{line-height:1.25;letter-spacing:0}'].join('');
const domSvg = fs.readFileSync(path.join(root, 'public/play/dom-full.svg'), 'utf8').replace(/width="480" height="800"/, '');
const hat = '<g transform="translate(60 20) rotate(9)"><path d="M-29 4Q-22-34 14-38Q34-34 40-12Q26-24 24 3Z" fill="#e5383b" stroke="#0b0a0a" stroke-width="1.5"/><rect x="-33" y="-1" width="64" height="11" rx="5.5" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="1.5"/><circle cx="41" cy="-9" r="7" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="1.5"/></g>';
const dom = (h) => (h ? domSvg.replace('viewBox="0 0 120 200"', 'viewBox="0 -26 120 226"').replace('</svg>', `${hat}</svg>`) : domSvg);
// RUSH's cat faces: the same drawings as in the comic
const src = fs.readFileSync(path.join(root, 'src/pages/comics/[panel].jpg.ts'), 'utf8'), at = src.indexOf('const catSvg');
const cat = new Function(`${src.slice(at, src.indexOf('const rushArt')).replace('(mood: string)', '(mood)').replace('const eyes: Record<string, string>', 'const eyes')}; return catSvg;`)();
const logo = fs.readFileSync(path.join(root, 'public/logo.svg'), 'utf8').match(/<symbol[^>]*>([\s\S]*?)<\/symbol>/)[1];
const dip = (n) => `<img src="${b64(`tools/newsroom/dip-${n}.webp`, 'image/webp')}">`;
const desk = (w) => `<svg viewBox="0 0 1080 430" style="width:${w};display:block"><path d="M60 14H1020L1080 430H0Z" fill="#171514" stroke="#f4f0ea" stroke-width="8"/></svg>`;
const globe = '<svg viewBox="0 0 800 800" class="globe"><g fill="none" stroke="#0b0a0a" stroke-width="7" opacity=".5">' + [90, 200, 300, 385].map((r) => `<ellipse cx="400" cy="400" rx="${r}" ry="390"/>`).join('') + [-240, -120, 0, 120, 240].map((y) => `<path d="M${400 - Math.sqrt(1 - (y / 390) ** 2) * 388} ${400 + y}H${400 + Math.sqrt(1 - (y / 390) ** 2) * 388}"/>`).join('') + '</g></svg>';
// the night of the bulletin: one star, a few flakes (fixed places, the same in every language)
const night = `<svg viewBox="0 0 1080 900" preserveAspectRatio="xMinYMin slice" class="night"><defs><radialGradient id="s" cx="25%" cy="21%" r="62%"><stop offset="0" stop-color="#f7d58a"/><stop offset=".12" stop-color="#7a5a2c"/><stop offset=".5" stop-color="#1b1716"/><stop offset="1" stop-color="#0b0a0a"/></radialGradient></defs><rect width="1080" height="900" fill="url(#s)"/><g transform="translate(-270 0)"><path d="M540 20Q548 176 572 184Q700 190 716 196Q576 204 570 214Q552 236 540 520Q528 236 510 214Q504 204 364 196Q380 190 508 184Q532 176 540 20Z" fill="#fff6dd"/></g>${Array.from({ length: 46 }, (_, i) => `<circle cx="${(i * 397) % 1080}" cy="${(i * 211) % 880}" r="${2 + (i % 4) * 1.6}" fill="#f4f0ea" opacity="${0.35 + (i % 5) * 0.13}"/>`).join('')}</svg>`;
// January: one drawn scene per feast behind the news desk (1080 × 900), and what the monkey wears
const flakes = (n, o = 1) => Array.from({ length: n }, (_, i) => `<circle cx="${(i * 397) % 1080}" cy="${(i * 211) % 880}" r="${2 + (i % 4) * 1.6}" fill="#f4f0ea" opacity="${(0.35 + (i % 5) * 0.13) * o}"/>`).join('');
const sky = (glow, x, y, body) => `<svg viewBox="0 0 1080 900" preserveAspectRatio="xMinYMin slice" class="night"><defs><radialGradient id="s" cx="${x}%" cy="${y}%" r="62%"><stop offset="0" stop-color="${glow}"/><stop offset=".45" stop-color="#1b1716"/><stop offset="1" stop-color="#0b0a0a"/></radialGradient></defs><rect width="1080" height="900" fill="url(#s)"/>${body}</svg>`;
const burst = (x, y, r, c, n = 16) => `<g stroke="${c}" stroke-width="7" stroke-linecap="round">${Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI, q = i % 2 ? 0.72 : 1; return `<path d="M${x + Math.cos(a) * r * 0.32} ${y + Math.sin(a) * r * 0.32}L${x + Math.cos(a) * r * q} ${y + Math.sin(a) * r * q}"/>`; }).join('')}</g><circle cx="${x}" cy="${y}" r="9" fill="${c}"/>`;
const cone = '<g transform="translate(60 21) rotate(8)"><path d="M-22 4L6-46L30 4Z" fill="#e5383b" stroke="#0b0a0a" stroke-width="1.5"/><path d="M-13-12L20-18M-19 0L28-6" stroke="#f4f0ea" stroke-width="4"/><circle cx="6" cy="-46" r="6" fill="#f7d58a" stroke="#0b0a0a" stroke-width="1.5"/></g>';
const beanie = '<g transform="translate(60 22)"><path d="M-33 2Q-34-34 0-35Q34-34 33 2Z" fill="#e5383b" stroke="#0b0a0a" stroke-width="1.5"/><path d="M-20-6V-27M-7-6V-32M7-6V-32M20-6V-27" stroke="#0b0a0a" stroke-width="1.6" opacity=".5"/><rect x="-36" y="-6" width="72" height="13" rx="6.5" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="1.5"/><circle cx="0" cy="-37" r="7.5" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="1.5"/></g>';
const wear = (h) => (h ? domSvg.replace('viewBox="0 0 120 200"', 'viewBox="0 -35 120 235"').replace('</svg>', `${h}</svg>`) : domSvg);
const dancer = (x, c) => `<g transform="translate(${x} 470)"><circle cx="0" cy="-96" r="25" fill="#d9a47c" stroke="#0b0a0a" stroke-width="5"/><path d="M-27-104Q0-140 27-104Z" fill="${c}" stroke="#0b0a0a" stroke-width="5"/><path d="M-30-66H30L42 44H-42Z" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="5"/><path d="M-37 0H37L40 22H-40Z" fill="${c}"/><path d="M-18 46L-26 116M18 46L30 112" stroke="#f4f0ea" stroke-width="15" stroke-linecap="round"/></g>`;
const SCENES = {
  newyear: [cone, sky('#4a2320', 27, 30, `${burst(270, 250, 190, '#f7d58a')}${burst(96, 470, 105, '#e5383b', 12)}${burst(470, 110, 84, '#f4f0ea', 12)}${burst(455, 500, 78, '#f7d58a', 12)}${flakes(20, 0.6)}`)],
  epiphany: [beanie, sky('#5b7488', 27, 24, `<circle cx="270" cy="190" r="86" fill="#f4f0ea"/><path d="M0 400H1080V900H0Z" fill="#16222b"/>${[[60, 440, 250], [330, 480, 210], [20, 530, 180], [250, 570, 280], [600, 450, 190], [830, 540, 230]].map(([x, y, w]) => `<path d="M${x} ${y}l${w * 0.18}-22h${w * 0.6}l${w * 0.22} 26l-${w * 0.2} 22h-${w * 0.66}Z" fill="#dfe8ec" stroke="#0b0a0a" stroke-width="5"/>`).join('')}<path d="M210 412h120M180 430h180" stroke="#f4f0ea" stroke-width="7" stroke-linecap="round" opacity=".7"/>${flakes(40)}`)],
  stjohn: [cone, sky('#6b4a20', 27, 34, `<g stroke="#0b0a0a" stroke-width="7"><path d="M60 600V410Q60 380 90 380H450Q480 380 480 410V600Z" fill="#d9a47c"/><path d="M60 440V410Q60 380 90 380H450Q480 380 480 410V440Q455 480 430 440Q405 490 375 440Q345 480 315 440Q290 495 260 440Q230 480 205 440Q175 490 145 440Q100 480 60 440Z" fill="#f4f0ea"/><path d="M130 380V270Q130 240 160 240H380Q410 240 410 270V380Z" fill="#e5383b"/></g>${[180, 240, 300, 360].map((x) => `<rect x="${x - 8}" y="164" width="16" height="78" fill="#f4f0ea" stroke="#0b0a0a" stroke-width="4"/><path d="M${x} 108Q${x + 24} 142 ${x} 160Q${x - 24} 142 ${x} 108Z" fill="#f7d58a"/>`).join('')}<text x="270" y="347" text-anchor="middle" font-family="D" font-weight="900" font-size="112" fill="#0b0a0a">ION</text>`)],
  culture: ['', sky('#7a5a2c', 27, 18, `<path d="M270 30Q276 128 288 134Q366 138 376 142Q290 146 286 152Q276 164 270 260Q264 164 254 152Q250 146 164 142Q174 138 252 134Q264 128 270 30Z" fill="#fff6dd"/><g stroke="#0b0a0a" stroke-width="8" stroke-linejoin="round"><path d="M34 350L270 400L506 350V590L270 650L34 590Z" fill="#e5383b"/><path d="M56 330Q170 310 270 380V610Q170 550 56 566Z" fill="#f4f0ea"/><path d="M484 330Q370 310 270 380V610Q370 550 484 566Z" fill="#fffaf0"/></g><g stroke="#0b0a0a" stroke-width="7" stroke-linecap="round" opacity=".65">${[0, 1, 2, 3].map((i) => `<path d="M88 ${376 + i * 44}Q160 ${370 + i * 44} ${i === 3 ? 180 : 232} ${(i === 3 ? 384 : 404) + i * 44}M452 ${376 + i * 44}Q380 ${370 + i * 44} ${i === 3 ? 360 : 308} ${(i === 3 ? 384 : 404) + i * 44}"/>`).join('')}</g>${flakes(24, 0.7)}`)],
  union: ['', sky('#4a2f20', 27, 40, `<path d="M-20 70Q270 190 560 60Q800 150 1100 60" fill="none" stroke="#f4f0ea" stroke-width="6"/>${Array.from({ length: 12 }, (_, i) => { const x = 10 + i * 48, y = 88 + Math.sin(((x + 20) / 580) * Math.PI) * 48; return `<path d="M${x} ${y}h40l-20 56Z" fill="${['#2f5fb3', '#f2c230', '#e5383b'][i % 3]}" stroke="#0b0a0a" stroke-width="4"/>`; }).join('')}<g transform="translate(-26 -12) scale(1.24)"><path d="M80 420Q135 470 175 420Q225 470 270 420Q320 470 365 420Q415 470 460 420" fill="none" stroke="#d9a47c" stroke-width="16" stroke-linecap="round"/>${[[80, '#2f5fb3'], [175, '#f2c230'], [270, '#e5383b'], [365, '#f2c230'], [460, '#2f5fb3']].map(([x, c]) => dancer(x, c)).join('')}</g>`)],
};
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage();
const shoot = async (html, w, h, { dir = 'ltr', lang = 'en', clear = false } = {}) => {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html lang="${lang}" dir="${dir}"><style>${css}body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${clear ? 'transparent' : '#0b0a0a'}}</style><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  // shrink any [data-fit] text until it stays inside its box
  await page.evaluate(() => document.querySelectorAll('[data-fit]').forEach((e) => { let s = parseFloat(getComputedStyle(e).fontSize); const max = +e.dataset.fit; while (s > 20 && (e.scrollHeight > max || e.scrollWidth > e.clientWidth + 1)) { s -= 3; e.style.fontSize = `${s}px`; } }));
  return page.screenshot({ omitBackground: clear });
};
const dirs = (d) => { fs.mkdirSync(path.join(out, d), { recursive: true }); return path.join(out, d); };

if (want('cards')) {
  const d = dirs('cards'), bible = JSON.parse(fs.readFileSync(path.join(root, 'src/data/daily/verses.json'), 'utf8')).verses;
  const { verses } = await import(path.join(root, 'src/data/daily.ts')); const n = verses.findIndex((v) => v[0] === 'John 1:5');
  for (const f of fs.readdirSync(path.join(root, 'src/content/i18n')).filter((x) => /^[a-z]{2}\.json$/.test(x))) {
    const l = f.slice(0, 2), x = JSON.parse(fs.readFileSync(path.join(root, 'src/content/i18n', f), 'utf8')).xmas, [ref, v] = l === 'en' ? verses[n] : (bible[l]?.[n] ?? ['', '']) /* no public-domain Bible for this language yet: no verse rather than another language */, dir = l === 'ar' ? 'rtl' : 'ltr';
    const card = (h) => `<style>.night{position:absolute;inset:0;width:100%;height:${h * 0.62}px}.dom{position:absolute;left:${1080 * 0.68}px;top:${h * 0.075}px;width:${h * 0.35}px;translate:-50% 0}.desk{position:absolute;inset-inline:0;top:${h * 0.475}px}.low{position:absolute;inset:${h * 0.525}px 0 0;padding:0 70px 56px;display:flex;flex-direction:column;gap:${h * 0.017}px;background:#171514;border-top:8px solid #f4f0ea}.k{align-self:start;background:#e5383b;color:#0b0a0a;padding:10px 24px;margin-top:-34px;font-weight:900;font-size:34px}.v{font-size:46px;line-height:1.35}.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:end;gap:30px;font-size:31px}.logo{width:170px;flex:none;color:#f4f0ea}</style>${night}<div class="dom">${dom(true)}</div>
      <div class="low"><p class="k">${x.kicker}</p><h1 class="d" data-fit="${h * 0.17}" style="font-size:132px">${x.head}</h1>${v && `<p class="v">${v} <span style="color:#b8b1a8;white-space:nowrap">${ref}</span></p>`}<div class="foot"><p>${x.sign.replace(/Mr\. D\.I\.P\.|RUSH/g, '<bdi>$&</bdi>')}</p><svg class="logo" viewBox="0 0 1224 616">${logo}</svg></div></div>`;
    fs.writeFileSync(path.join(d, `christmas-${l}.jpg`), await sharp(await shoot(card(1350), 1080, 1350, { dir, lang: l })).jpeg({ quality: 82, mozjpeg: true }).toBuffer());
    if (l === 'en' || l === 'ro') { fs.mkdirSync(path.join(root, 'reports/drafts'), { recursive: true }); fs.writeFileSync(path.join(root, `reports/drafts/christmas-story-${l}.jpg`), await sharp(await shoot(card(1920), 1080, 1920, { lang: l })).jpeg({ quality: 88 }).toBuffer()); }
  }
  // the same scene without words, for the home page
  fs.writeFileSync(path.join(d, 'christmas.webp'), await sharp(await shoot(`<style>.night{position:absolute;inset:0;width:100%;height:100%}.dom{position:absolute;left:720px;top:130px;width:470px;translate:-50% 0}.desk{position:absolute;left:0;top:760px}</style>${night}<div class="dom">${dom(true)}</div><div class="desk">${desk('1080px')}</div>`, 1080, 900)).resize(900).webp({ quality: 78 }).toBuffer());
  const { feasts } = await import(path.join(root, 'src/data/feasts.ts'));
  for (const [id, [hatSvg, scene]] of Object.entries(SCENES)) {
    if (one && one !== id) continue;
    const ft = feasts[id];
    for (const l of ft.text ? Object.keys(ft.text) : Object.keys(bible).concat('en', 'bg')) {
      const x = ft.text?.[l] ?? JSON.parse(fs.readFileSync(path.join(root, `src/content/i18n/${l}.json`), 'utf8'))[ft.key], dir = l === 'ar' ? 'rtl' : 'ltr', bdi = (s) => s.replace(/Mr\. D\.I\.P\.|RUSH/g, '<bdi>$&</bdi>');
      const card = (h) => `<style>.night{position:absolute;inset:0;width:100%;height:${h * 0.62}px}.dom{position:absolute;left:${1080 * 0.72}px;top:${h * 0.075}px;width:${h * 0.33}px;translate:-50% 0}.low{position:absolute;inset:${h * 0.525}px 0 0;padding:0 70px 56px;display:flex;flex-direction:column;gap:${h * 0.017}px;background:#171514;border-top:8px solid #f4f0ea}.k{align-self:start;background:#e5383b;color:#0b0a0a;padding:10px 24px;margin-top:-34px;font-weight:900;font-size:34px}.v{font-size:38px;line-height:1.35}.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:end;gap:30px;font-size:31px}.logo{width:170px;flex:none;color:#f4f0ea}</style>${scene}<div class="dom">${wear(hatSvg)}</div>
      <div class="low"><p class="k">${x.kicker}</p><h1 class="d" data-fit="${h * 0.13}" style="font-size:120px">${x.head}</h1><p class="v" data-fit="${h * 0.2}">${bdi(x.text)}</p><div class="foot"><p>${bdi(x.sign)}</p><svg class="logo" viewBox="0 0 1224 616">${logo}</svg></div></div>`;
      fs.writeFileSync(path.join(d, `${id}-${l}.jpg`), await sharp(await shoot(card(1350), 1080, 1350, { dir, lang: l })).jpeg({ quality: 82, mozjpeg: true }).toBuffer());
    }
    fs.writeFileSync(path.join(d, `${id}.webp`), await sharp(await shoot(`<style>.night{position:absolute;inset:0;width:100%;height:100%}.dom{position:absolute;left:775px;top:130px;width:450px;translate:-50% 0}.desk{position:absolute;left:0;top:760px}</style>${scene}<div class="dom">${wear(hatSvg)}</div><div class="desk">${desk('1080px')}</div>`, 1080, 900)).resize(900).webp({ quality: 78 }).toBuffer());
  }
}

const ST = [ // id, art, English, Romanian, width of the art in px
  ['dip-more', dip(57), 'MORE.', 'MAI MULT.', 380], ['dip-scream', dip(22), 'AAARGH!', 'AAARGH!', 400], ['dip-metal', dip(31), 'That is so metal.', 'Metal curat.', 390],
  ['dip-riff', dip(26), 'One riff. Just one.', 'Un riff. Doar unul.', 380], ['dip-time', dip(33), 'Perfect time to scream.', 'Ora perfectă de urlat.', 210], ['dip-respect', dip(38), 'Respect.', 'Respect.', 300],
  ['rush-again', cat('deadpan'), 'Again.', 'Încă o dată.', 330], ['rush-told', cat('smug'), 'Told you.', 'Ți-am zis.', 330], ['rush-okay', cat('cry'), '…okay.', '…bine.', 330],
  ['rush-final', cat('shock'), 'final_FINAL_v3', 'final_FINAL_v3', 330], ['rush-record', cat('love'), 'Record it.', 'Înregistrează.', 330],
  ['dom-evening', dom(false), 'Good evening.', 'Bună seara.', 200], ['dom-riffs', dom(false), 'Paid in riffs.', 'Plătit în riffuri.', 200], ['dom-christmas', dom(true), 'Merry Christmas!', 'Crăciun fericit!', 190],
  ['scars', '', 'The scars don’t get the final word.', 'Cicatricile nu au ultimul cuvânt.', 0],
];
if (want('stickers')) {
  // white die-cut edge: the picture's own shape, grown by a few pixels
  const edge = async (png) => {
    const a = await sharp(png).extractChannel(3).blur(7).threshold(5).toBuffer();
    const white = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#fff' } }).joinChannel(a).png().toBuffer();
    return sharp(white).composite([{ input: png }]).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
  };
  for (const [k, l] of [[2, 'en'], [3, 'ro']]) {
    const d = dirs(`stickers/${l}`);
    for (const s of ST) {
      const html = `<style>.s{position:absolute;inset:16px;display:flex;flex-direction:column;align-items:center;justify-content:${s[1] ? 'flex-end' : 'center'}}.a{width:${s[4]}px;margin-bottom:-26px;display:flex;justify-content:center;flex:0 1 auto;min-height:0}.a>*{width:100%;max-height:${s[1] ? 372 : 0}px;object-fit:contain;object-position:bottom}.t{max-width:470px;text-align:center;position:relative;font-size:${s[1] ? 92 : 128}px;color:${s[1] ? '#0b0a0a' : '#f4f0ea'};background:${s[1] ? '#f4f0ea' : '#e5383b'};padding:.1em .28em .16em;rotate:-2deg;text-wrap:balance}</style><div class="s">${s[1] && `<div class="a">${s[1]}</div>`}<p class="t d" data-fit="${s[1] ? 150 : 460}">${s[k]}</p></div>`;
      const png = await shoot(html, 512, 512, { clear: true });
      if (s === ST[0]) fs.rmSync(path.join(d, `bd316-stickers-${l}.zip`), { force: true });
      fs.writeFileSync(path.join(d, `${s[0]}.webp`), await edge(png)); // 512x512 under 100 KB: WhatsApp's and Telegram's sticker size
    }
    execFileSync('python3', ['-m', 'zipfile', '-c', `bd316-stickers-${l}.zip`, ...ST.map((s) => `${s[0]}.webp`)], { cwd: d });
  }
}

const cut = (x) => `<div class="pic">${x}</div>`;
const news = `<div class="pic news">${globe}<div class="dm">${dom(false)}</div></div>`;
const ME = [ // id, ground, art, English, Romanian
  ['one-riff', '#5fc3e4', cut(dip(26)), '6 PM. “Just one riff.”', 'Ora 18. „Doar un riff.”', cut(dip(57)), '3 AM.', 'Ora 3 dimineața.'],
  ['fader', '#e5383b', cut(cat('smug')), 'RUSH, after turning the vocals down by 0.1 dB', 'RUSH, după ce a dat vocea mai încet cu 0,1 dB'],
  ['phone', '#b79bff', cut(cat('shock')), '“It sounds better on my phone.”', '„Pe telefon sună mai bine.”'],
  ['comments', '#e5383b', news, 'Local man releases song. Checks the comments 400 times.', 'Un localnic lansează o piesă. Verifică comentariile de 400 de ori.'],
  ['noise', '#ff8b3d', cut(dip(22)), 'Me, calmly, after “metal is just noise”', 'Eu, calm, după „metalul e doar zgomot”'],
  ['mix-38', '#3df0c0', cut(dip(38)), 'Pretending to hear the difference between mix 37 and mix 38', 'Mă prefac că aud diferența dintre mixul 37 și mixul 38'],
  ['label', '#5fc3e4', cut(cat('cry')), 'The record label calls. It is the electricity company.', 'Sună casa de discuri. E de la curent.'],
  ['therapist', '#e5383b', news, 'Therapist: “Monkeys can’t read the news.” The news:', 'Terapeutul: „Maimuțele nu citesc știri.” Știrile:'],
];
if (want('memes')) {
  const mark = (l) => `<svg viewBox="0 0 1224 616" style="position:absolute;right:36px;bottom:32px;width:120px;color:#0b0a0a">${logo}</svg>`;
  for (const l of ['en', 'ro']) {
    const d = dirs(`memes/${l}`);
    for (const m of ME) {
      const t = l === 'en' ? 3 : 4, two = m[5];
      const base = `<style>body{background:${m[1]}!important;color:#0b0a0a}.h{position:absolute;inset:48px 48px auto;font-size:150px;text-wrap:balance}.pic{position:absolute;inset:360px 0 0;display:flex;justify-content:center;align-items:end}.pic>img,.pic>svg:not(.globe){height:100%;width:auto;max-width:860px;object-fit:contain;object-position:bottom}.pic>svg:not(.globe){height:88%}.news .globe{position:absolute;width:760px;left:160px;top:20px}.news .dm{width:400px;position:relative;margin-bottom:-90px}.half{position:absolute;left:0;right:0;height:540px;overflow:hidden}.half .h{inset:44px auto auto 44px;width:470px;font-size:130px}.half .pic{inset:30px 20px 0 480px}</style>`;
      const html = two ? `${base}<div class="half" style="top:0">${m[2]}<p class="h d" data-fit="430">${m[t]}</p></div><div class="half" style="top:540px;background:#0b0a0a;color:#f4f0ea">${two}<p class="h d" data-fit="430">${m[t + 3]}</p></div>` : `${base}${m[2]}<p class="h d" data-fit="300">${m[t]}</p>${mark(l)}`;
      fs.writeFileSync(path.join(d, `${m[0]}.jpg`), await sharp(await shoot(html, 1080, 1080, { lang: l })).jpeg({ quality: 80, mozjpeg: true }).toBuffer());
    }
  }
}

if (want('gifs')) {
  // 16 pictures, moved by hand; movement only, no flashing
  const d = dirs('gifs'), N = 16, wave = (i, k = 1) => Math.sin((i / N) * Math.PI * 2 * k);
  const GI = [
    ['dom-headbang', '#e5383b', (i) => `<div style="position:absolute;left:120px;top:20px;width:240px;transform-origin:50% 60%;transform:rotate(${wave(i, 2) * 9}deg) translateY(${Math.abs(wave(i, 2)) * 16}px)">${dom(false)}</div>`],
    ['rush-nod', '#0b0a0a', (i) => `<div style="position:absolute;left:70px;top:70px;width:340px;transform-origin:50% 90%;transform:translateY(${Math.abs(wave(i, 1)) * 26}px) rotate(${wave(i, 1) * 5}deg)">${cat('deadpan')}</div>`],
    ['dip-scream', '#ff8b3d', (i) => `<div style="position:absolute;inset:0;transform:translate(${wave(i, 5) * 7}px,${wave(i, 3) * 5}px) scale(${1.02 + Math.abs(wave(i, 1)) * 0.1});transform-origin:50% 40%;display:flex;align-items:end;justify-content:center">${dip(22).replace('<img', '<img style="height:92%"')}</div>`],
    ['dom-christmas', '#1b1716', (i) => `${Array.from({ length: 26 }, (_, k) => `<i style="position:absolute;left:${(k * 137) % 480}px;top:${(((k * 83) % 480) + (i / N) * 480) % 480}px;width:${6 + (k % 3) * 3}px;aspect-ratio:1;border-radius:50%;background:#f4f0ea"></i>`).join('')}<div style="position:absolute;left:130px;top:50px;width:225px;transform-origin:50% 90%;transform:rotate(${wave(i, 1) * 4}deg)">${dom(true)}</div>`],
  ];
  for (const [id, bg, draw] of GI) {
    const tmp = fs.mkdtempSync('/tmp/gif-');
    for (let i = 0; i < N; i++) fs.writeFileSync(`${tmp}/${String(i).padStart(2, '0')}.png`, await shoot(`<style>body{background:${bg}!important}</style>${draw(i)}`, 480, 480));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '14', '-i', `${tmp}/%02d.png`, '-vf', 'scale=400:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', '-loop', '0', path.join(d, `${id}.gif`)]);
    fs.writeFileSync(path.join(d, `${id}-still.webp`), await sharp(`${tmp}/04.png`).resize(400).webp({ quality: 78 }).toBuffer()); // for visitors who asked for less motion
    fs.rmSync(tmp, { recursive: true });
  }
}
await browser.close();
