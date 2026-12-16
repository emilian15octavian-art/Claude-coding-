// Social metadata + thumbnail + hive hand-off. Nothing is posted from here: the Studio only builds a
// draft for the site hive (POST /api/fans/admin/studio), sent when Dip taps "Send to hive" himself.
import { ollamaJson } from './prompt.mjs';
import { keywords } from './lyrics.mjs';
import { timelineDuration } from './graph.mjs';

export const SITE_LINE = 'bleedingdebts316.com';
const BASE_TAGS = ['#BleedingDebts316', '#ChristianMetal', '#RomanianMetal', '#metal'];

export const PLATFORMS = {
  '9:16': ['instagram', 'tiktok', 'youtube_shorts', 'facebook'],
  '16:9': ['youtube', 'facebook'],
  '1:1': ['instagram', 'facebook'],
  '4:5': ['instagram', 'facebook'],
};

/** Hook, captions and hashtags. Ollama writes variants when online; a rule-based draft otherwise. */
export async function socialMeta(g, { title = '', songTitle = '', aiLabel = true } = {}) {
  const lyric = (g.words || []).map((w) => w.w).join(' ');
  const kws = keywords(`${lyric} ${title}`, 4);
  const sys = 'You write social captions for Bleeding Debts 316, a Romanian Christian metal duo (Mr. D.I.P. + Rush The Flow). Facts must be true; no fake numbers. Reply JSON: {"hooks":[3 short on-screen hooks, max 8 words],"caption":"2-3 lines, ends with a question","hashtags":[6-10 tags]}.';
  const user = `Video: ${g.mode === 'mv' ? 'music video' : g.mode === 'long' ? 'long video' : 'short reel'}, ${Math.round(timelineDuration(g))}s, song "${songTitle}", BPM ${g.music?.bpm || 'n/a'}. Lyric words: ${lyric.slice(0, 400) || 'none'}. Title: ${title}.`;
  const ai = await ollamaJson(sys, user);
  const hooks = Array.isArray(ai?.hooks) && ai.hooks.length >= 3 ? ai.hooks.slice(0, 5).map(String) : [
    'No label. No budget. Heavy metal from Romania.',
    songTitle ? `Turn this up: ${songTitle}` : 'You get one listen. Make it count.',
    kws[0] ? `This one is about ${kws[0]}.` : 'Would you play this in church?',
  ];
  const tags = [...new Set([...BASE_TAGS, ...(Array.isArray(ai?.hashtags) ? ai.hashtags.map((t) => `#${String(t).replace(/^#/, '').replace(/\s+/g, '')}`) : kws.map((k) => `#${k}`))])].slice(0, 10);
  const caption = `${ai?.caption || `${hooks[0]}\nWhich line hits you hardest?`}\n\n${SITE_LINE}${aiLabel ? '\n(Edited with AI tools)' : ''}`;
  return { hooks, caption, hashtags: tags, engine: ai ? 'ollama' : 'rules', chapters: g.meta?.chapters || [] };
}

/** Hook frame for the thumbnail: first chorus/drop on the timeline, else 1 s in. */
export function hookTime(g) {
  const off = g.music?.offset || 0;
  const s = (g.music?.sections || []).find((x) => (x.label === 'drop' || x.label === 'chorus') && x.start - off >= 0);
  return Math.max(0.5, s ? s.start - off + 0.4 : 1);
}

/** Draft payload for the site hive studio route (owner rule: posts only through the hive). */
export function hivePayload({ aspect, mediaUrl, meta, when }) {
  return { add: { platforms: PLATFORMS[aspect] || ['instagram'], text: `${meta.caption}\n\n${meta.hashtags.join(' ')}`, when: when || null, media: { url: mediaUrl } } };
}
