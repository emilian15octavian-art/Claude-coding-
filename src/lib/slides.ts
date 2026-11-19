/**
 * Carousel slide sets for the 📅 Promoter (rendered by src/pages/slides/[slide].jpg.ts). One set per theme, 4 slides,
 * 2 photo variants. Only TRUE facts the site already states, or Bible verses. Keep lines short: they are read on a phone.
 */
export type Slide = { text: string; small?: string; gold?: boolean };
export type SlideSet = { theme: 'faith' | 'song' | 'feature' | 'band' | 'community'; slides: Slide[] };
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
];
// photo for a slide: spread over the whole gallery so carousels rarely repeat a shot (same result every build)
export const slidePhoto = (photos: string[], theme: number, variant: number, n: number) => photos[(theme * 11 + variant * 5 + n * 3) % photos.length];
// The list health.json gives the Promoter: per theme, each variant's 4 slide URLs and a description
export const slideIndex = () => SLIDE_SETS.map((s) => ({ theme: s.theme, says: s.slides.map((x) => x.text.replace(/\n/g, ' ')).join(' / '), variants: Array.from({ length: SLIDE_VARIANTS }, (_, v) => s.slides.map((_x, n) => `/slides/${s.theme}-${v + 1}-${n + 1}.jpg`)) }));
