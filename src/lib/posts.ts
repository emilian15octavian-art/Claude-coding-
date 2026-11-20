/**
 * Text posts ("single posts with text") for the 📅 Promoter: typographic 4:5 cards rendered at build time by
 * src/pages/posts/[post].jpg.ts (satori + resvg + sharp, the same free pipeline as the carousels). One card a day goes
 * out in the 13:30 (Romania time) single slot instead of a plain photo: text cards get read, saved and shared more.
 * Layouts follow proven open formats (statement / list / verse / question) found by the 🔎 Template Finder.
 * Only TRUE facts the site already states, or Bible verses. Nothing invented: no numbers, no fake quotes.
 */
export type TextPost = {
  id: string;
  theme: 'faith' | 'song' | 'feature' | 'band' | 'community';
  layout: 'statement' | 'list' | 'verse' | 'question';
  kicker: string; // small red line on top
  text: string; // the big text (\n = line break)
  items?: string[]; // list layout only
  foot?: string; // small gold line at the bottom
};

export const TEXT_POSTS: TextPost[] = [
  { id: 'faith-1', theme: 'faith', layout: 'verse', kicker: 'WHAT KEEPS US GOING', text: 'The light shines\nin the darkness,\nand the darkness\nhas not overcome it.', foot: 'JOHN 1:5 (ESV)' },
  { id: 'faith-2', theme: 'faith', layout: 'statement', kicker: 'HEAVY MUSIC. HONEST FAITH.', text: 'We write\nthrough the doubt,\nnot around it.', foot: 'BLEEDING DEBTS 316' },
  { id: 'faith-3', theme: 'faith', layout: 'verse', kicker: 'FOR THE TIRED ONES', text: 'Come to me,\nall you who are weary\nand burdened,\nand I will give you rest.', foot: 'MATTHEW 11:28 (NIV)' },
  { id: 'song-1', theme: 'song', layout: 'statement', kicker: 'HOW OUR SONGS GET MADE', text: 'After the day job.\nBefore the sleep.\nEvery single one.', foot: 'HEAR THEM FREE · LINK IN BIO' },
  { id: 'song-2', theme: 'song', layout: 'list', kicker: 'OUR STUDIO', text: 'What it takes:', items: ['Two guys', 'Day jobs first', 'Way too many late nights'], foot: 'ORIGINAL METAL FROM ROMANIA' },
  { id: 'song-3', theme: 'song', layout: 'question', kicker: 'SETTLE THIS', text: 'Last note of\nthe chorus:\nup or down?', foot: 'TELL US IN THE COMMENTS' },
  { id: 'feature-1', theme: 'feature', layout: 'list', kicker: 'OUR WEBSITE, FREE', text: 'Not just songs:', items: ['8 metal arcade games', 'A leaderboard', 'A fan pass'], foot: 'LINK IN BIO' },
  { id: 'feature-2', theme: 'feature', layout: 'statement', kicker: 'YES, REALLY', text: 'Our band website\nhas a metal arcade.', foot: '8 GAMES · ZERO COST · LINK IN BIO' },
  { id: 'feature-3', theme: 'feature', layout: 'question', kicker: 'BE HONEST', text: 'Would you play\na game made\nby a metal band?', foot: 'IT IS FREE · LINK IN BIO' },
  { id: 'band-1', theme: 'band', layout: 'list', kicker: 'WHO WE ARE', text: 'Bleeding Debts 316:', items: ['Mr. D.I.P. on vocals', 'RUSH on production', 'No label'], foot: 'CHRISTIAN METAL · ROMANIA' },
  { id: 'band-2', theme: 'band', layout: 'statement', kicker: 'THE WHOLE BAND', text: 'Two guys.\nZero label.\nNo quitting.', foot: 'BLEEDING DEBTS 316' },
  { id: 'band-3', theme: 'band', layout: 'question', kicker: 'QUESTION FOR YOU', text: 'What got you\ninto metal?', foot: 'WE READ EVERY ANSWER' },
  { id: 'community-1', theme: 'community', layout: 'statement', kicker: 'FIRST TO HEAR IT', text: 'The next song\ndrops on our\nnewsletter first.', foot: 'JOIN FREE · LINK IN BIO' },
  { id: 'community-2', theme: 'community', layout: 'list', kicker: 'HOW TO HELP A DIY BAND', text: 'Costs you nothing:', items: ['Share a song', 'Save this post', 'Tell one friend'], foot: 'THANK YOU' },
  { id: 'community-3', theme: 'community', layout: 'question', kicker: 'FOR THE NIGHT SHIFT', text: 'What song\ngets you through\na hard week?', foot: 'DROP IT BELOW' },
];

// What the card says in one line (for the caption writer and alt text)
export const postSays = (p: TextPost) => [p.kicker, p.text.replace(/\n/g, ' '), ...(p.items ?? []), p.foot].filter(Boolean).join(' / ');
export const textPostIndex = () => TEXT_POSTS.map((p) => ({ id: p.id, theme: p.theme, layout: p.layout, says: postSays(p), url: `/posts/${p.id}.jpg` }));
