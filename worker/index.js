import { withKeys } from './keys.js';
import { withAI } from './airouter.js';
import { games } from './games.js';
import { survey } from './survey.js';
import { heal } from './heal.js';
import { media } from './range.js';
// Cloudflare Worker in front of the static site. It only runs for the paths listed in
// wrangler.jsonc → assets.run_worker_first; everything else is served straight from dist/.
//  - /google…html : Google's verification file (Cloudflare would otherwise redirect "/file.html" → "/file")
//  - /api/dom     : Mr. D.O.M. 🐒, the band's monkey assistant (Cloudflare Workers AI, free daily allowance)
//  - /qr          : the printed QR code's address: opens the Links page in the visitor's language
//  - /api/wall…   : fan wall (band posts, fan reactions and moderated comments; see wall.js)
import { wall, limited } from './wall.js';
import { runChecks } from './health.js';
import { runBots, logUnknown } from './bots.js';
import { fans, publicFounders } from './fans.js';
import { mesh } from './mesh.js';

const VERIFY = {
  '/google853763245a87759b.html': 'google-site-verification: google853763245a87759b.html',
};

// Tried in order: if Cloudflare retires or limits one model, the next one answers.
const MODELS = ['@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.1-8b-instruct', '@cf/meta/llama-3.2-3b-instruct', '@cf/mistral/mistral-7b-instruct-v0.1'];
const LANGS = { en: 'English', fr: 'French', ro: 'Romanian', it: 'Italian', es: 'Spanish', de: 'German', nl: 'Dutch', pl: 'Polish', hu: 'Hungarian', ar: 'Arabic', ru: 'Russian', bg: 'Bulgarian', sr: 'Serbian', el: 'Greek' };

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});

const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const JOKES = [
  '🐒 Why did the metalhead monkey get kicked out of the zoo? Too much head-banana-ing.',
  '🐒 I tried a stage dive once. Landed in a fruit bowl. Best show of my life.',
  '🐒 My favourite genre? Groove metal. Groove because I dance, metal because the banana cage is steel.',
  '🐒 RUSH asked me to tune the guitar. I peeled it instead. We do not talk about it.',
];
const HELLOS = [
  '🐒 Ooh ooh, hello! Mr. D.O.M. here. Want songs, videos, shows or booking info?',
  '🐒 Hey hey! The monkey is in. Ask me anything about Bleeding Debts 316.',
  '🐒 Salut! Banana break is over, I am all yours. What do you want to know?',
];
const DEFAULTS = [
  '🐒 Hmm, that one is above my branch. Try asking about the songs, the videos, shows, merch or booking.',
  '🐒 My banana brain did not catch that. I know about the music, the videos, shows and how to contact the band.',
  '🐒 Good question, wrong monkey! For anything special, use the contact form or write to bleedingdebts316@gmail.com.',
];

/** Answers without AI (used when Workers AI is unavailable or the daily free allowance is used up). */
export const fallback = (text, lang) => {
  const q = text.toLowerCase();
  const topics = [
    [/spotify/, `🐒 Spotify? I searched every banana crate in the building. We are not there: not lost, just allergic. Listen on SoundCloud (soundcloud.com/bleedingdebts316) and YouTube instead!`],
    [/song|music|track|listen|soundcloud|pies|muzic|musique|musica|música|песн|музык|τραγούδ|μουσικ|أغني|موسيق|hören|hoeren|horen|luister|muziek|słucha|slucha|hallgat|слуша|sluša|slusa/, `🎵 Four singles so far: Killer Maze, InsurREXion (MANIA), Gray Gatz Be and cornucopium. Listen on SoundCloud (soundcloud.com/bleedingdebts316) or on the Music page.`],
    [/video|clip|youtube|видео|βίντεο|فيديو/, '🎬 Two official videos are out: cornucopium and InsurREXion (MANIA). Find them on the Videos page or at youtube.com/@bleedingdebts316'],
    [/show|concert|gig|tour|ticket|bilet|billet|концерт|συναυλ|حفل/, '🎟️ No shows announced yet. Join the newsletter and you will be the first to know.'],
    [/merch|shop|buy|t-shirt|tricou|magazin|boutique|tienda|negozio|мерч|магазин|κατάστημα|متجر/, '👕 The merch shop opens soon. Bananas not included. Sign up for the newsletter to be first in line.'],
    [/book|contact|email|mail|booking|rezerv|контакт|επικοινων|حجز|اتصال/, '📩 Booking and messages: use the contact form on the site, or write to bleedingdebts316@gmail.com'],
    [/joke|funny|glum|banc|blague|barzelletta|chiste|шутк|ανέκδοτ|نكتة/, () => pickOne(JOKES)],
    [/d\.?o\.?m|monkey|maimu|singe|scimmia|mono|обезьян|μαϊμού|قرد|who are you|cine e[sș]ti/, '🐒 I am Mr. D.O.M., the band\'s monkey assistant. I know the songs, the videos, the shows and how to book the band. Ask away!'],
    [/^(hi|hey|hello|salut|buna|bună|ciao|hola|bonjour|привет|γεια|مرحبا)\b/, () => pickOne(HELLOS)],
    [/member|who|band|trup|groupe|gruppo|grupo|группа|συγκρότημα|فرقة/, '🤘 Bleeding Debts 316 is original metal from Romania, formed in 2026: Rush The Flow (RUSH) on production, mixing, mastering, composing, video editing and getting the music out there, and Mr. D.I.P. (D\'8ONE) on vocals, lyrics and performance; he is also a writer and novelist and built this website, the design and the marketing.'],
    [/newsletter|subscribe|abon|inscri|iscri|suscri|подпис|εγγραφ|اشترك/, '📰 The newsletter sign-up is on the home page and the Newsletter page. A few e-mails a year, never spam.'],
  ];
  for (const [rx, answer] of topics) if (rx.test(q)) return typeof answer === 'function' ? answer() : answer;
  return pickOne(DEFAULTS);
};

const unknownDefault = (r) => DEFAULTS.includes(r);

// Guiding link: an answer to "where can I listen / watch / book you" must point somewhere. When the AI forgets,
// one line "👉 /<lang>/<page>/" is added in the visitor's language (slugs must match src/i18n/routes.ts; checked by
// scripts/checks/links.mjs). Answers that already contain a page path or a music link are left alone.
export const GUIDE_MUSIC = { en: 'music', fr: 'musique', ro: 'muzica', it: 'musica', es: 'musica', ar: 'musiqa', ru: 'muzyka', el: 'mousiki', de: 'musik', nl: 'muziek', pl: 'muzyka', hu: 'zene', bg: 'muzika', sr: 'muzika' };
export const GUIDE_VIDEOS = { en: 'videos', fr: 'videos', ro: 'videoclipuri', it: 'video', es: 'videos', ar: 'fidyu', ru: 'video', el: 'vinteo', de: 'videos', nl: 'videos', pl: 'wideo', hu: 'videok', bg: 'videoklipove', sr: 'video' };
export const GUIDE_CONTACT = { en: 'contact', fr: 'contact', ro: 'contact', it: 'contatti', es: 'contacto', ar: 'ittisal', ru: 'kontakty', el: 'epikoinonia', de: 'kontakt', nl: 'contact', pl: 'kontakt', hu: 'kapcsolat', bg: 'kontakt', sr: 'kontakt' };
// Matched on the question with accents removed and only at the START of a word (so "heart", "Facebook", "zenekar"
// or "soundtrack" never trigger). Arabic is matched anywhere in the word (its prefixes like ال- are attached).
const W = (alts) => new RegExp(`(?<!\\p{L})(?:${alts})`, 'iu');
const GUIDE_INTENTS = [ // order matters: "clips" before music, booking before music ("book the band for a music festival")
  [W('videos?(?!\\p{L})|videoclip|videoklip|clips?(?!\\p{L})|klip|youtube|wideo|видео|клип|βιντεο') , /فيديو/u, GUIDE_VIDEOS],
  [W('book(?:ing|s)?(?!\\p{L})|reserv|rezerv|prenot|buch(?:e|en|t|ung)(?!\\p{L})|boek|festival|contact|kontakt|kapcsolat|контакт|επικοινων'), /حجز|اتصال/u, GUIDE_CONTACT],
  [W('listen|hear(?:d)?(?!\\p{L})|songs?(?!\\p{L})|music|musik|musique|musica|muzic|muziek|muzyk|tracks?(?!\\p{L})|stream|horen|hoeren|hore(?!\\p{L})|anhor|luister|s[lł]ucha|hallgat|ascult|ecout|ascolt|sentir|escuch|oir(?!\\p{L})|ouvir|слуша|чуя|чуе|slusa|akou|ακου|ακουσ|песн|музык|τραγουδ|μουσικ'), /استمع|استماع|موسيق|أغني/u, GUIDE_MUSIC],
];
// questions about people or jokes never get a forced page link
const GUIDE_SKIP = W('who(?!\\p{L})|joke|funny|cine(?!\\p{L})|qui(?!\\p{L})|chi(?!\\p{L})|quien|wer(?!\\p{L})|kto(?!\\p{L})|ki(?!\\p{L})|ko(?!\\p{L})|кто|кой|ποιος|ανεκδοτ|banc|blague|witz|chiste|barzelletta|шутк');
const plain = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const hasGuide = (reply) => /\/[a-z]{2}\//.test(reply) || /ko-fi|soundcloud|youtube/i.test(reply);
export const withGuide = (reply, question, lang) => {
  if (!reply || hasGuide(reply)) return reply;
  const q = plain(question);
  if (GUIDE_SKIP.test(q)) return reply;
  const hit = GUIDE_INTENTS.find(([rx, ar]) => rx.test(q) || ar.test(question));
  return hit ? `${reply}\n👉 /${lang}/${hit[2][lang] || hit[2].en}/` : reply;
};
// 🖤 "How can I support the band?" gets one true answer, never the AI's: on 24 Dec 2026 it sent a Romanian fan to an
// address that does not exist. The Ko-fi address must match src/content/settings/site.json (check:worker compares them).
// Not exported: Cloudflare refuses to start a worker whose main file exports a plain text (check:runtime).
const KOFI = 'https://ko-fi.com/marinescuemiliand8one';
const SUPPORT = W('ko-?fi|hall of founders|donat|donez|donar|donac|donaz|doner|support (?:you|the band|your|bleeding|rush|mr|this)|sustin|soutenir|soutien|faire un don(?!\\p{L})|sostener|supportar|apoyar|apoyo|unterstutzen|spende|steunen|wesprzec|wspierac|wspomoc|darowizn|tamogat|adomany|поддерж|пожертв|донат|подкреп|дарен|подрж|донац|podrz|στηρι|υποστηρι|δωρεα');
const SUPPORT_SAY = {
  en: ['€5 on Ko-fi gets you a personal thank-you from the band and a place in the Hall of Founders:', 'No money? Send one song to a friend. That helps too.'],
  ro: ['Cu 5 € pe Ko-fi primești o mulțumire personală de la trupă și un loc în Hall of Founders:', 'Nu ai bani? Trimite o piesă unui prieten. Ajută și asta.'],
  fr: ['Avec 5 € sur Ko-fi, tu reçois un merci personnel du groupe et une place dans le Hall of Founders :', 'Pas d\'argent ? Envoie un morceau à un ami. Ça aide aussi.'],
  it: ['Con 5 € su Ko-fi ricevi un grazie personale dalla band e un posto nella Hall of Founders:', 'Niente soldi? Manda un brano a un amico. Aiuta anche quello.'],
  es: ['Con 5 € en Ko-fi recibes un agradecimiento personal de la banda y un lugar en el Hall of Founders:', '¿Sin dinero? Envía una canción a un amigo. Eso también ayuda.'],
  de: ['Für 5 € auf Ko-fi bekommst du ein persönliches Dankeschön der Band und einen Platz in der Hall of Founders:', 'Kein Geld? Schick einem Freund einen Song. Das hilft auch.'],
  nl: ['Voor € 5 op Ko-fi krijg je een persoonlijk bedankje van de band en een plek in de Hall of Founders:', 'Geen geld? Stuur een nummer naar een vriend. Dat helpt ook.'],
  pl: ['Za 5 € na Ko-fi dostajesz osobiste podziękowanie od zespołu i miejsce w Hall of Founders:', 'Nie masz pieniędzy? Wyślij utwór znajomemu. To też pomaga.'],
  hu: ['5 €-ért a Ko-fin személyes köszönetet kapsz a zenekartól és helyet a Hall of Foundersben:', 'Nincs pénzed? Küldj el egy dalt egy barátodnak. Az is segít.'],
  ru: ['За 5 € на Ko-fi ты получишь личную благодарность от группы и место в Hall of Founders:', 'Нет денег? Отправь одну песню другу. Это тоже помогает.'],
  bg: ['За 5 € в Ko-fi получаваш лична благодарност от групата и място в Hall of Founders:', 'Нямаш пари? Изпрати една песен на приятел. И това помага.'],
  sr: ['За 5 € на Ko-fi добијаш личну захвалност бенда и место у Hall of Founders:', 'Немаш новца? Пошаљи једну песму пријатељу. И то помаже.'],
  el: ['Με 5 € στο Ko-fi παίρνεις ένα προσωπικό ευχαριστώ από την μπάντα και μια θέση στο Hall of Founders:', 'Δεν έχεις χρήματα; Στείλε ένα τραγούδι σε έναν φίλο. Βοηθάει κι αυτό.'],
  ar: ['مقابل 5 € على Ko-fi تحصل على شكر شخصي من الفرقة ومكان في Hall of Founders:', 'لا تملك المال؟ أرسل أغنية إلى صديق. هذا يساعد أيضًا.'],
};
export const supportAnswer = (question, lang) => (SUPPORT.test(plain(question)) || /دعم|تبرع/u.test(question) ? `🐒 ${SUPPORT_SAY[lang][0]} ${KOFI}\n${SUPPORT_SAY[lang][1]}` : '');

// ✉️ "How can I contact you?" gets one fixed answer too (25 Dec 2026: the AI wrote German into Greek and "two ways for me to
// like you" in Serbian). Address = src/content/band/band.json; page slug = src/i18n/routes.ts (check:worker compares both).
const MAIL = 'bleedingdebts316@gmail.com';
const CONTACT_SLUG = { en: 'contact', fr: 'contact', ro: 'contact', it: 'contatti', es: 'contacto', ar: 'ittisal', ru: 'kontakty', el: 'epikoinonia', de: 'kontakt', nl: 'contact', pl: 'kontakt', hu: 'kapcsolat', bg: 'kontakt', sr: 'kontakt' };
const CONTACT = W('contact(?! sport| lens)|skontakt|get in touch|reach (?:you|the band|out)|e-?mail|kontakt|contatt|legatura|kapcsolat|elerhet|erhetl|связат|свърж|контакт|επικοινων');
const CONTACT_SAY = {
  en: 'Write to the band at', ro: 'Scrie-ne la', fr: 'Écris au groupe à', it: 'Scrivi alla band a', es: 'Escribe a la banda a',
  de: 'Schreib der Band an', nl: 'Schrijf de band op', pl: 'Napisz do zespołu na', hu: 'Írj a zenekarnak:', ru: 'Пиши группе на',
  bg: 'Пиши на групата на', sr: 'Пиши бенду на', el: 'Γράψε στην μπάντα στο', ar: 'راسل الفرقة على',
};
const CONTACT_FORM = {
  en: 'Or use the form:', ro: 'Sau folosește formularul:', fr: 'Ou utilise le formulaire :', it: 'Oppure usa il modulo:', es: 'O usa el formulario:',
  de: 'Oder nutze das Formular:', nl: 'Of gebruik het formulier:', pl: 'Albo użyj formularza:', hu: 'Vagy használd az űrlapot:', ru: 'Или заполни форму:',
  bg: 'Или използвай формата:', sr: 'Или попуни формулар:', el: 'Ή χρησιμοποίησε τη φόρμα:', ar: 'أو استخدم النموذج:',
};
export const contactAnswer = (question, lang) => {
  const l = CONTACT_SAY[lang] ? lang : 'en';
  return CONTACT.test(plain(question)) || /تواصل|اتصال|راسل|بريد/u.test(question) ? `🐒 ${CONTACT_SAY[l]} ${MAIL}\n${CONTACT_FORM[l]} /${l}/${CONTACT_SLUG[l]}/` : '';
};

// No invented links: an outside address stays only if it is written in the FACTS (or is the band's own). A made-up address on
// a site the band does use becomes the band's real one; any other is removed, and so is a page of this site that does not exist.
const URLISH = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|ro|net|org|io|fm|me|tv|eu|info|app|dev|link|page|site|shop|store|co|de|fr|it|es|nl|pl|hu|ru|bg|rs|gr|be|gg|ly)(?![\p{L}\d.-]*@)(?:\/[^\s<>"')\]]*)?/giu;
const bare = (u) => u.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[.,;:!?/)]+$/, '');
export const honestLinks = (reply, facts) => {
  const real = [...new Set([...(facts.match(URLISH) ?? []), KOFI, 'https://bleedingdebts316.com', 'https://soundcloud.com/bleedingdebts316', 'https://youtube.com/@bleedingdebts316'].map((u) => u.replace(/[.,;:!?)]+$/, '')))];
  const known = new Map(real.map((u) => [bare(u), u])), pages = new Set(facts.match(/\/[a-z]{2}\/[a-z0-9\-/]*/g) ?? []);
  const slash = (u) => (u.endsWith('/') ? u : `${u}/`);
  let out = reply.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, (m) => (/^bleedingdebts316@gmail\.com$/i.test(m) || facts.includes(m) ? m : 'bleedingdebts316@gmail.com'));
  out = out.replace(URLISH, (m, at, all) => {
    if (all[at - 1] === '@') return m; // part of an e-mail address
    const end = m.match(/[.,;:!?)]+$/)?.[0] ?? '', b = bare(m), host = b.split('/')[0];
    if (known.has(b)) return m;
    if (host === 'bleedingdebts316.com') { const p = b.slice(host.length); return pages.has(slash(p)) ? m : `https://bleedingdebts316.com${end}`; }
    const same = real.find((u) => bare(u).split('/')[0] === host);
    return same ? same + end : end;
  });
  if (pages.size) out = out.replace(/(^|[\s("“„«:])(\/[a-z]{2}\/[a-z0-9\-/]*)(#[a-z0-9-]+)?/g, (m, pre, p) => (p.length === 4 || pages.has(slash(p)) ? m : pre));
  return out.replace(/\(\s*\)/g, '').replace(/^[ \t()[\].,:;!?]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').replace(/ +([.,!?])/g, '$1').trim();
};
// 👍/👎 on an answer: kept (last 200, no personal data) for the Dom Lab; a 👎 question is queued for the Trainer.
export const domFeedback = async (request, env) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  const vote = b?.vote === 'up' ? 'up' : b?.vote === 'down' ? 'down' : null;
  if (!vote || typeof b?.q !== 'string') return json({ error: 'vote and q needed' }, 400);
  if (await limited(env, request, 'domfb', 2)) return json({ ok: true, limited: true });
  const lang = LANGS[b?.lang] ? b.lang : 'en';
  const clean = (t, n) => String(t || '').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/\+?\d[\d\s().-]{6,}\d/g, '[number]').slice(0, n);
  if (env.WALL) {
    const list = (await env.WALL.get('dom-feedback', 'json')) ?? [];
    list.unshift({ vote, q: clean(b.q, 160), a: clean(b.a, 300), lang, date: new Date().toISOString().slice(0, 10) });
    await env.WALL.put('dom-feedback', JSON.stringify(list.slice(0, 200)));
    if (vote === 'down') await logUnknown(env, b.q, lang);
  }
  return json({ ok: true });
};

export const domChat = async (request, env) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  if ((request.headers.get('Content-Type') || '').indexOf('application/json') !== 0) return json({ error: 'JSON only' }, 415);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  const lang = LANGS[body?.lang] ? body.lang : 'en';
  const history = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-8)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }));
  const last = history.filter((m) => m.role === 'user').pop();
  if (!last) return json({ error: 'No question' }, 400);
  // Where the visitor is right now, so "this song" / "this page" make sense (path and title only, both cleaned)
  const pagePath = typeof body?.page?.path === 'string' && /^\/[a-z0-9\-/]{0,120}$/.test(body.page.path) ? body.page.path : '';
  const pageTitle = typeof body?.page?.title === 'string' ? body.page.title.replace(/[\n\r<>]/g, ' ').slice(0, 120) : '';
  // One question every 3 seconds per visitor keeps the free AI allowance for everyone
  if (await limited(env, request, 'dom', 3)) return json({ reply: '🐒 Easy, tiger! Give the monkey 3 seconds to peel his banana, then ask again.', source: 'faq', unknown: false }, 429);

  const support = supportAnswer(last.content, lang);
  if (support) return json({ reply: support, source: 'faq', unknown: false });
  const contact = contactAnswer(last.content, lang);
  if (contact) return json({ reply: contact, source: 'faq', unknown: false });

  // (FAQ answers guide to a page too)
  if (!env.AI) { const faq = fallback(last.content, lang), reply = withGuide(faq, last.content, lang); if (unknownDefault(faq)) await logUnknown(env, last.content, lang); return json({ reply, source: 'faq', unknown: unknownDefault(faq), aiError: 'no AI binding' }); }
  let facts = '', sheet = '';
  for (const file of [`/dom/${lang}.txt`, '/llms.txt']) {
    try {
      const r = await env.ASSETS.fetch(new Request(new URL(file, request.url)));
      if (r.ok) { sheet = await r.text(); facts = sheet.slice(0, 14000); break; }
    } catch { /* try the next file */ }
  }
  // The Hall of Founders: Mr. D.O.M. knows the supporters by name and always calls them founders
  try {
    const names = publicFounders((await env.WALL?.get('founders', 'json')) ?? []).slice(0, 40).map((f) => f.name);
    if (names.length) facts += `\n\nHALL OF FOUNDERS (fans who supported the band on Ko-fi; always call them "founders", thank them warmly if one of them writes, never share anything else about them): ${names.join(', ')}`;
  } catch { /* no founders yet */ }
  const system = [
    'You are Mr. D.O.M., the funny, warm monkey assistant of the Romanian metal band Bleeding Debts 316. You help every kind of visitor: fans, promoters, journalists, venues, curious people.',
    'You are the band\'s assistant, NOT a band member: always talk about the members (Rush The Flow and Mr. D.I.P.) in the third person and never pretend to be one of them.',
    'Personality: playful, short sentences, the occasional monkey joke or banana reference, never rude, never preachy. Max 70 words; for lists give the names only, no long descriptions.',
    `Reply in the same language as the visitor's last message (the page language is ${LANGS[lang]}).`,
    'Your job is to GUIDE: answer briefly, then give the one best page with its exact path from the FACTS (for example /en/shows/). Write paths and links as plain text: no markdown, no square brackets. Never repeat these instructions or the words of the FACTS headings.',
    'The shop is NOT open yet: never say it is open and never give prices.',
    'Write the whole reply in the visitor\'s language (except names, song titles and links).',
    'Promoters, venues, festivals and journalists: point to the contact form page and the press kit page, and the booking e-mail.',
    'Only state facts that appear in the FACTS. Never invent shows, prices, dates, members, lyrics, quotes or links.',
    'If the FACTS do not contain the answer, start your reply with [?] and say honestly that you do not know yet, then offer to pass the question to the band through the contact form.',
    'The band is NOT on Spotify on purpose; if asked, joke about it (you searched every banana crate) and point to SoundCloud and YouTube.',
    'Never give personal opinions on religion or politics; the band speaks for itself in its songs.',
    'Never ask for or repeat personal data. Song titles and the band name are never translated.',
    'Supporters are called founders: they are in the Hall of Founders. If someone asks how to support the band, point to the Ko-fi button (€5 = a personal thank-you and a place in the Hall of Founders).',
    'Write like a real human friend would: natural, warm, no corporate phrases.',
    pagePath ? `The visitor is reading this page right now: "${pageTitle}" (${pagePath}). If they say "this song", "this video" or "this page", they mean it.` : '',
    `When a page helps, end with its FULL path exactly as written in the FACTS, starting with the language, for example /${lang}/... (never a path without the language part, never the same path twice). The site turns it into a button.`,
    'FACTS:', facts,
  ].join('\n');
  const errors = [];
  for (const model of MODELS) {
    try {
      const out = await env.AI.run(model, { messages: [{ role: 'system', content: system }, ...history], max_tokens: 320, temperature: 0.7 });
      const raw = typeof out === 'string' ? out : out?.response ?? out?.result?.response ?? out?.choices?.[0]?.message?.content ?? '';
      let reply = String(typeof raw === 'string' ? raw : JSON.stringify(raw)).trim();
      const unknown = /^\s*\[\?\]/.test(reply) || reply.includes('[?]');
      reply = reply.replace(/\[\?\]\s*/g, '').replace(/\*\*/g, '')
        .replace(/\[([^\]\n]{1,60})\]\s*\(?\s*(\/[a-z]{2}\/[^\s)]*)\)?/g, '$1: $2')
        .replace(/\[([^\]\n]{1,60})\]/g, '$1')
        // a path without its language part (e.g. "/muzica/") leads nowhere: drop it; then drop repeated paths
        .replace(/(^|[\s(])\/(?!(?:en|fr|ro|it|es|de|nl|pl|hu|ar|ru|bg|sr|el)\/)[a-z0-9-]+(?:\/[a-z0-9-]*)*\/?(?=[\s).,!?]|$)/g, '$1')
        .replace(/(\/[a-z]{2}\/[a-z0-9\-/]*)([\s\S]*?)\n+\s*\1\s*$/, '$1$2')
        .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      reply = honestLinks(reply, sheet);
      reply = withGuide(reply, last.content, lang);
      if (reply) { if (unknown) await logUnknown(env, last.content, lang); return json({ reply, source: 'ai', model, unknown }); }
      errors.push(`${model}: empty answer`);
    } catch (e) {
      errors.push(`${model}: ${String(e?.message || e).slice(0, 160)}`);
    }
  }
  console.log('Mr. D.O.M. AI failed', errors);
  const faq = fallback(last.content, lang);
  const reply = withGuide(faq, last.content, lang); // the AI was busy: the FAQ answer still points to the right page
  return json({ reply, source: 'faq', unknown: unknownDefault(faq), aiError: errors.join(' | ') });
};

// Links page address in each language (must match src/i18n/routes.ts; checked by scripts/checks/links.mjs).
export const LINKS_SLUG = { en: 'links', fr: 'liens', ro: 'linkuri', it: 'link', es: 'enlaces', de: 'links', nl: 'links', pl: 'linki', hu: 'linkek', ar: 'rawabit', ru: 'ssylki', bg: 'vrazki', sr: 'linkovi', el: 'syndesmoi' };

// Short address printed in the QR code (short = fewer dots = scans faster, even on small stickers).
// Sends the visitor to the Links page in their phone's language; the address on paper never has to change.
export const qrRedirect = (request) => {
  const accepted = (request.headers.get('Accept-Language') || '').toLowerCase().split(',')
    .map((part) => { const [tag, q] = part.trim().split(';q='); return { lang: tag.slice(0, 2), q: q ? Number(q) : 1 }; })
    .sort((a, b) => b.q - a.q);
  const lang = (accepted.find((a) => LANGS[a.lang]) || { lang: 'en' }).lang;
  const target = new URL(`/${lang}/${LINKS_SLUG[lang]}/`, request.url);
  target.searchParams.set('utm_source', 'qr');
  target.searchParams.set('utm_medium', 'print');
  return new Response(null, { status: 302, headers: { Location: target.toString(), 'Cache-Control': 'private, max-age=300', Vary: 'Accept-Language' } });
};

export default {
  // Every AI call goes through the switchboard (airouter.js); its counters are saved once the answer is on its way.
  async fetch(request, env, ctx) {
    env = withAI(env);
    try { return await this.handle(request, env); }
    finally { if (env.AI?.flush) { const f = env.AI.flush(); if (ctx?.waitUntil) ctx.waitUntil(f); else await f; } }
  },
  async handle(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/fans/admin/') || pathname.startsWith('/api/wall/admin/')) env = await withKeys(env); // keys saved in the admin 🔑 box
    if (VERIFY[pathname]) {
      return new Response(VERIFY[pathname], { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    if (pathname === '/qr' || pathname === '/qr/') return qrRedirect(request);
    if (pathname === '/api/dom') return domChat(request, env);
    if (pathname === '/api/dom/feedback') return domFeedback(request, env);
    if (pathname === '/api/games') return games(request, env);
    if (pathname === '/api/survey') return survey(request, env);
    if (pathname === '/api/heal') return heal(request, env);
    if (pathname.startsWith('/api/mesh/')) return mesh(request, env, pathname); // 🔀 git-host mesh: signed push webhooks + admin status
    if (pathname === '/api/kofi' || pathname === '/api/founders' || pathname === '/api/launch' || pathname === '/api/vault' || pathname === '/api/weather' || pathname === '/api/milestones' || pathname === '/api/newsletter/joined' || pathname === '/api/collab' || pathname.startsWith('/api/studio-media/') || pathname.startsWith('/api/fans/') || pathname.startsWith('/n/')) return fans(request, env, pathname);
    if (pathname === '/api/wall' || pathname.startsWith('/api/wall/')) return wall(request, env, pathname, { domChat: (req) => domChat(req, env), fans, qrRedirect });
    if (/^\/(film|reels|vera)\//.test(pathname)) return media(request, env); // video and sound in parts, for iPhones
    return env.ASSETS.fetch(request);
  },
  // Weekly self-check (wrangler.jsonc → triggers.crons). Report: admin page.
  // The bot team (bots.js): Cloudflare wakes it every 8 hours; each bot runs only when its cooldown is over,
  // within a fixed request budget per shift.
  async scheduled(_event, env, ctx) {
    env = withAI(await withKeys(env));
    const origin = 'https://bleedingdebts316.com';
    ctx.waitUntil((async () => {
      let health = {};
      try { health = await (await env.ASSETS.fetch(new Request(`${origin}/health.json`))).json(); } catch { /* bots cope */ }
      try { await runBots(env, origin, { domChat: (req) => domChat(req, env), health, runChecks, deps: { wall, fans, qrRedirect } }); }
      finally { await env.AI?.flush?.(); }
    })());
  },
};
