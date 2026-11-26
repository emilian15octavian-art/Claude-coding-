// 🎞️ Scene map for lyric reels: free-use stock footage must fit the band's world - dystopian, apocalyptic, abstract,
// heavy (band brief, 26 Nov 2026). Each song gets search terms from its own theme (SONG_THEMES in captionbank.js);
// footage that fights the mood (beaches, weddings, smiling crowds, products, pets, sports) is filtered out by its tags.
export const BAND_SCENES = ['dystopian city', 'abandoned ruins', 'apocalypse sky', 'storm clouds', 'smoke abstract', 'fire embers',
  'dark fog', 'industrial decay', 'lightning night', 'glitch abstract', 'empty highway night', 'ash falling'];

export const SONG_SCENES = {
  'killer-maze': ['storm clouds', 'labyrinth', 'warning siren', 'empty city', 'apocalypse sky', 'tornado', 'nuclear cooling tower'],
  'insurrexion-mania': ['breaking chains', 'rabbit hole tunnel', 'old oak tree storm', 'ancient ruins', 'dna helix abstract', 'fire embers', 'industrial machine'],
  'cornucopium': ['tv static', 'glitch abstract', 'surveillance camera', 'sinking ship', 'shattered glass', 'scrap metal', 'microphone dark'],
  'gray-gatz-be': ['burning wardrobe', 'raven', 'crystal abstract', 'dead leaves wind', 'tunnel light', 'spiral abstract', 'dark fog'],
};

// tags that break the mood: never used for the band
export const OFF_MOOD = /\b(beach|wedding|bride|smil\w*|happy|party|dance|dancing|baby|child|kids?|puppy|dog|cat|pet|food|cooking|product|business|office|sport|soccer|football|yoga|fitness|holiday|christmas|santa|flowers?|sunny|summer|vacation|couple|kiss|love)\b/i;

export const scenesFor = (song, n = 3, seed = 0) => {
  const pool = [...(SONG_SCENES[song] ?? []), ...BAND_SCENES];
  return Array.from({ length: n }, (_, k) => pool[(seed + k * 3) % pool.length]);
};
export const fitsMood = (hit) => !OFF_MOOD.test(String(hit?.tags || ''));
