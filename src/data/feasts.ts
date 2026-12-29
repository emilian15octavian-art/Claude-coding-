/**
 * Feast-day bulletins on the home page (src/components/Bulletin.astro). Each shows only on its days, by the visitor's own
 * calendar, so nothing has to be released on the day. Dates are month-day, first and last day included.
 * The first feast of the list is written into the page; the others are fetched on their day (src/pages/news/feast/), so the page stays light.
 * Russian and Serbian visitors keep Christmas on 7 January. Add ?feast=union (or another name) to a home page address
 * to see it any day. Pictures: node scripts/tools/make-newsroom.mjs cards
 * Rule (DIP, 29 Dec 2026): "we don't need a holiday theme now": the winter holidays are off until WINTER_HOLIDAYS is true again (ask DIP first).
 * Rule (DIP, 24 Dec 2026): nobody says Merry Christmas before Christmas; a feast starts on its day, not on the eve.
 * Rule (DIP, 23 Dec 2026): we are the joke, never the faith.
 */
export interface Words { kicker: string; head: string; text: string; sign: string }
export interface Feast {
  from: string; to: string;
  lang?: Record<string, [string, string]>; // other days in these languages
  text?: Record<string, Words>; // Romanian days: only the languages written here. Without it: src/content/i18n "<key>.*", every language
  key?: string;
}
/** Christmas, New Year, Epiphany, Saint John, and the Christmas sticker and GIF in the newsroom. When this is turned on, also run: node scripts/tools/make-newsroom.mjs stickers (the sticker zip) */
export const WINTER_HOLIDAYS: boolean = false;
const WINTER = ['christmas', 'newyear', 'epiphany', 'stjohn'];
export const feasts: Record<string, Feast> = {
  christmas: { key: 'xmas', from: '12-25', to: '12-27', lang: { ru: ['01-07', '01-08'], sr: ['01-07', '01-08'] } },
  newyear: { key: 'newyear', from: '01-01', to: '01-02' },
  epiphany: { from: '01-06', to: '01-06', text: {
    en: { kicker: 'Evening news, Epiphany edition', head: 'The water is cold. The news is good.', text: 'Good evening. Today in Romania the waters are blessed, and brave people jump into a freezing river after the cross. Mr. D.I.P. and RUSH are only brave on stage. They sent a towel.', sign: 'A blessed Epiphany from Mr. D.I.P., RUSH and the monkey.' },
    ro: { kicker: 'Știrile de seară, ediție de Bobotează', head: 'Apa e rece. Vestea e bună.', text: 'Bună seara. Azi se sfințesc apele, iar oameni curajoși sar după cruce într-un râu înghețat. Mr. D.I.P. și RUSH sunt curajoși doar pe scenă. Au trimis un prosop.', sign: 'O Bobotează binecuvântată de la Mr. D.I.P., RUSH și maimuță.' },
  } },
  stjohn: { from: '01-07', to: '01-07', text: {
    en: { kicker: "Evening news, Saint John's edition", head: 'Today everyone is called John.', text: "Good evening. It is Saint John's Day. In Romania that means cake from every Ion, Ioan, Ioana, Ionuț and Nelu you know. Until the cake runs out, my name is Ion.", sign: 'Happy name day from Mr. D.I.P., RUSH and the monkey.' },
    ro: { kicker: 'Știrile de seară, ediție de Sfântul Ioan', head: 'Azi toată lumea e Ion.', text: 'Bună seara. E Sfântul Ioan, adică tort de la fiecare Ion, Ioan, Ioana, Ionuț și Nelu pe care îi știi. Până se termină tortul, mă cheamă Ion.', sign: 'La mulți ani de ziua numelui, de la Mr. D.I.P., RUSH și maimuță.' },
  } },
  culture: { from: '01-15', to: '01-15', text: {
    en: { kicker: 'Evening news, poetry edition', head: 'Tonight we read.', text: "Good evening. It is Romania's National Culture Day, the birthday of the poet Mihai Eminescu. Mr. D.I.P. writes about sorrow too. Eminescu just never needed an amplifier.", sign: 'Read a poem tonight. Mr. D.I.P., RUSH and the monkey.' },
    ro: { kicker: 'Știrile de seară, ediție de poezie', head: 'În seara asta citim.', text: 'Bună seara. E Ziua Culturii Naționale, ziua de naștere a lui Mihai Eminescu. Și Mr. D.I.P. scrie despre durere. Doar că Eminescu n-a avut niciodată nevoie de amplificator.', sign: 'Citește o poezie în seara asta. Mr. D.I.P., RUSH și maimuța.' },
  } },
  union: { from: '01-24', to: '01-24', text: {
    en: { kicker: 'Evening news, Union Day edition', head: 'Two became one.', text: 'Good evening. On 24 January 1859, Wallachia chose the same ruler as Moldavia: Alexandru Ioan Cuza. Two countries agreed on one man. Our two musicians still cannot agree on one tempo.', sign: 'Happy Union Day from Mr. D.I.P., RUSH and the monkey.' },
    ro: { kicker: 'Știrile de seară, ediție de Unire', head: 'Doi au devenit unul.', text: 'Bună seara. Pe 24 ianuarie 1859, Țara Românească a ales același domn ca Moldova: pe Alexandru Ioan Cuza. Două țări s-au înțeles asupra unui om. Cei doi muzicieni ai noștri încă nu se înțeleg asupra unui tempo.', sign: 'La mulți ani de Ziua Unirii, de la Mr. D.I.P., RUSH și maimuță.' },
  } },
};
export const feastsFor = (lang: string) => Object.entries(feasts).filter(([id, f]) => (WINTER_HOLIDAYS || !WINTER.includes(id)) && (!f.text || f.text[lang]))
  .map(([id, f]) => [id, ...(f.lang?.[lang] ?? [f.from, f.to])] as [string, string, string]);
