/**
 * Feast-day bulletins on the home page (src/components/Bulletin.astro). Each shows only on its days, by the visitor's own
 * calendar, so nothing has to be released on the day. Dates are month-day, first and last day included.
 * Russian and Serbian visitors keep Christmas on 7 January. Add ?feast=christmas to a home page address to see it any day.
 * Rule (DIP, 24 Dec 2026): nobody says Merry Christmas before Christmas; a feast starts on its day, not on the eve.
 * Rule (DIP, 23 Dec 2026): we are the joke, never the faith.
 */
export const feasts = { christmas: { from: '12-25', to: '12-27', lang: { ru: ['01-07', '01-08'], sr: ['01-07', '01-08'] } as Record<string, [string, string]> } };
