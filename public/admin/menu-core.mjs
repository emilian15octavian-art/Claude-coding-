// Admin menu, pure part: which category each section belongs to, plain-word aliases for search, and the search itself.
// Tested in tests/menu.test.mjs. Matching is by section id first, then by its title (ids like "sec-12" are made up
// for sections without one, so titles carry those).
export const CATEGORIES = [
  { id: 'create', label: 'Create', icon: '🎬' },
  { id: 'publish', label: 'Publish', icon: '📣' },
  { id: 'community', label: 'Fans & press', icon: '🤝' },
  { id: 'hive', label: 'Hive & bots', icon: '🐝' },
  { id: 'settings', label: 'Settings', icon: '🔑' },
];

// [category, title regex, aliases]
const RULES = [
  ['create', /hive gallery|^gallery$/i, 'gallery upload phone photos videos camera roll share sounds sfx sound bank whoosh riser'],
  ['create', /music templates|^templates$/i, 'templates template viral capcut slot auto reel short tiktok shorts pov photo dump loop drop countdown carousel'],
  ['create', /hook reel|^reel$/i, 'reel video edit capcut short tiktok shorts lyrics karaoke render mp4 export song hook music video'],
  ['create', /photo .*video lab|^lab$/i, 'lab photo picture colour color filter look lut grade brightness hi-res upscale ai video fix'],
  ['create', /clipper/i, 'clipper clip cut trim captions subtitles long video shorts'],
  ['publish', /autopilot/i, 'autopilot schedule posting slots calendar promoter automatic queue'],
  ['publish', /cross 316 studio|^studio$/i, 'studio facebook instagram meta post queue schedule caption upload media'],
  ['publish', /^new post|newpost/i, 'new post fan wall news photo video home page publish'],
  ['publish', /^posts$/i, 'posts fan wall comments delete moderate'],
  ['publish', /absolute hook rule/i, 'hook rule first line opening writing captions'],
  ['community', /press desk/i, 'press media journalists epk interview'],
  ['community', /profile kit/i, 'profile bio kit links branding'],
  ['community', /inbox/i, 'inbox messages collaborate contact email'],
  ['community', /outreach/i, 'outreach email pitch playlist curators writer'],
  ['community', /milestones/i, 'milestones community goals followers'],
  ['community', /founders/i, 'founders supporters hall names'],
  ['community', /patreon/i, 'patreon supporters vault members'],
  ['community', /next launch|countdown/i, 'launch countdown release date home page'],
  ['community', /opportunities/i, 'opportunities playlists dj radio funding grants submit'],
  ['hive', /claude desk/i, 'claude desk jobs ask tasks requests'],
  ['hive', /hive jobs/i, 'hive jobs bots queue status'],
  ['hive', /knowledge/i, 'knowledge transcripts links learn sources'],
  ['hive', /playbook/i, 'playbook writing rules bots style voice'],
  ['hive', /bot team/i, 'bots team promoter courier curator status'],
  ['hive', /council/i, 'council review agents decisions'],
  ['hive', /holy ghost/i, 'holy ghost security cyber safety passwords phishing'],
  ['hive', /site health/i, 'health uptime errors status speed checks'],
  ['hive', /^to do/i, 'to do todo tasks list'],
  ['settings', /connections hub/i, 'connections hub tiktok youtube instagram facebook threads bluesky x connect accounts status posting metricool'],
  ['settings', /connections and keys|^keys$/i, 'keys token api key composio connect password login accounts instagram facebook settings'],
];
const BY_ID = { keys: /connections and keys/i, clipper: /clipper/i, gallery: /hive gallery/i, templates: /music templates/i, reel: /hook reel/i, lab: /photo .*video lab/i, studio: /cross 316 studio/i, newpost: /^new post/i };
const ruleFor = (id, title) => {
  const t = String(title || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  return RULES.find(([, rx]) => rx.test(t)) || (BY_ID[id] ? RULES.find(([, rx]) => rx.source === BY_ID[id].source) : null);
};
export const categoryOf = (id, title) => ruleFor(id, title)?.[0] || 'hive';
export const aliasesOf = (id, title) => ruleFor(id, title)?.[2] || '';

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// items: [{ id, title, aliases, text }] → ids of the items that contain EVERY word of the term (prefix match), best first:
// a word in the title or aliases counts 3, in the body 1.
export function search(term, items) {
  const words = norm(term).split(' ').filter(Boolean);
  if (!words.length) return items.map((x) => x.id);
  const scored = [];
  for (const it of items) {
    const head = ` ${norm(`${it.title} ${it.aliases}`)}`, body = ` ${norm(it.text)}`;
    let score = 0, all = true;
    for (const w of words) {
      const inHead = head.includes(` ${w}`), inBody = body.includes(` ${w}`);
      if (!inHead && !inBody) { all = false; break; }
      score += inHead ? 3 : 1;
    }
    if (all) scored.push([score, it.id]);
  }
  return scored.sort((a, b) => b[0] - a[0]).map(([, id]) => id);
}
