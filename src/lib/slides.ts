/**
 * Carousel slide sets for the 📅 Promoter (rendered by src/pages/slides/[slide].jpg.ts). One set per theme, 4 slides,
 * 2 photo variants. Only TRUE facts the site already states, or Bible verses. Keep lines short: they are read on a phone.
 */
export type Slide = { text: string; small?: string; gold?: boolean };
// The 'why…' themes are 📚 THE WHYS, the education series (Monday and Wednesday): honest answers from our own life as an
// indie band with day jobs. No invented statistics; opinions are framed as ours.
export type SlideSet = { theme: 'faith' | 'song' | 'feature' | 'band' | 'community' | `why${string}`; slides: Slide[] };
export const SLIDE_VARIANTS = 2;

export const SLIDE_SETS: SlideSet[] = [
  { theme: 'faith', slides: [
    { text: 'No label.\nNo budget.\nNo quitting.' },
    { text: 'Two guys from Romania\nwriting through the doubt.' },
    { text: 'The light shines\nin the darkness.', small: 'JOHN 1:5', gold: true },
    { text: 'Heavy music.\nHonest faith.', small: 'HEAR IT FREE · LINK IN BIO' },
  ] },
  { theme: 'song', slides: [
    { text: 'Made after\nthe day job.' },
    { text: 'No label.\nNo filter.' },
    { text: 'Original metal\nfrom Romania.' },
    { text: 'Turn it up.', small: 'FREE ON OUR SITE · LINK IN BIO' },
  ] },
  { theme: 'feature', slides: [
    { text: 'Our website\nhas a metal arcade.' },
    { text: '8 games.\nZero cost.' },
    { text: 'Fan pass.\nLeaderboard.\nPuzzle library.' },
    { text: 'Go play.', small: 'LINK IN BIO' },
  ] },
  { theme: 'band', slides: [
    { text: 'Two guys.\nZero label.' },
    { text: 'Mr. D.I.P. on vocals.\nRUSH on production.' },
    { text: 'Underground metal\nstill gets made.' },
    { text: 'Hear everything free.', small: 'LINK IN BIO' },
  ] },
  { theme: 'community', slides: [
    { text: 'The next song\ndrops in your\ninbox first.' },
    { text: 'Not on an\nalgorithm.' },
    { text: 'Founders: €5 on Ko-fi.\nYour name on the wall.', gold: true },
    { text: 'Get in early.', small: 'NEWSLETTER · LINK IN BIO' },
  ] },
  { theme: 'whyjob', slides: [
    { text: 'Why do we\nkeep our\nday jobs?', small: 'THE WHYS · 1', gold: true },
    { text: 'Rent doesn’t\ncare about riffs.' },
    { text: 'No label.\nNo advance.\nThe job pays\nfor the music.' },
    { text: 'So we write\nafter 6 PM.', small: 'DAY JOB TOO? TELL US BELOW' },
  ] },
  { theme: 'whyfree', slides: [
    { text: 'Why give our\nsongs away\nfor free?', small: 'THE WHYS · 2', gold: true },
    { text: 'Someone might\nneed this one\nthis week.' },
    { text: 'A fan who\nfinds us beats\na sale we\nnever make.' },
    { text: 'If it helps,\nshare it.', small: 'ALL FREE ON OUR SITE · LINK IN BIO' },
  ] },
  { theme: 'whylabel', slides: [
    { text: 'Why no\nrecord label?', small: 'THE WHYS · 3', gold: true },
    { text: 'We say what\nwe believe.' },
    { text: 'Slower.\nHarder.\nBut ours.' },
    { text: 'Would you\nsign or stay\nindie?', small: 'VOTE IN THE COMMENTS' },
  ] },
  { theme: 'whyfaith', slides: [
    { text: 'Why Christian\nmetal?', small: 'THE WHYS · 4', gold: true },
    { text: 'Heavy music\ncan hold\nheavy questions.' },
    { text: 'Faith isn’t\nquiet for us.' },
    { text: 'The light shines\nin the darkness.', small: 'JOHN 1:5 (ESV)', gold: true },
  ] },
  { theme: 'whyslow', slides: [
    { text: 'Why does one\nsong take\nmonths?', small: 'THE WHYS · 5', gold: true },
    { text: 'Written at night.' },
    { text: 'Recorded on\nweekends.\nMixed until\nour ears quit.' },
    { text: 'Worth it?\nYou decide.', small: 'HEAR THEM FREE · LINK IN BIO' },
  ] },
  { theme: 'whypost', slides: [
    { text: 'Why do we\npost every day?', small: 'THE WHYS · 6', gold: true },
    { text: 'Nobody finds\na band that\nstays quiet.' },
    { text: 'Every post is\na door someone\nmight walk\nthrough.' },
    { text: 'You walked in.\nWelcome.', small: 'FOLLOW FOR MORE' },
  ] },
  { theme: 'whyshare', slides: [
    { text: 'Why does one\nshare matter?', small: 'THE WHYS · 7', gold: true },
    { text: 'Every big band\nwas once\na small band.' },
    { text: 'Someone\nshared them.' },
    { text: 'Be that\nsomeone.', small: 'SEND THIS TO A METALHEAD' },
  ] },
  { theme: 'whygames', slides: [
    { text: 'Why does a\nmetal band\nmake games?', small: 'THE WHYS · 8', gold: true },
    { text: 'A band can be\nmore than\na playlist.' },
    { text: '8 free games.\nA leaderboard.\nA fan pass.' },
    { text: 'Come play.', small: 'LINK IN BIO' },
  ] },
];
// photo for a slide: spread over the whole gallery so carousels rarely repeat a shot (same result every build)
export const slidePhoto = (photos: string[], theme: number, variant: number, n: number) => photos[(theme * 11 + variant * 5 + n * 3) % photos.length];
// The list health.json gives the Promoter: per theme, each variant's 4 slide URLs and a description
export const slideIndex = () => SLIDE_SETS.map((s) => ({ theme: s.theme, says: s.slides.map((x) => x.text.replace(/\n/g, ' ')).join(' / '), variants: Array.from({ length: SLIDE_VARIANTS }, (_, v) => s.slides.map((_x, n) => `/slides/${s.theme}-${v + 1}-${n + 1}.jpg`)) }));
