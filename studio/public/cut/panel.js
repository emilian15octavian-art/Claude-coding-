// Review panel: several critics review the same edit independently, then argue about each other's findings.
// Pattern from awesome-llm-apps "LLM Panel Agent Team" (Apache-2.0, github.com/Shubhamsaboo/awesome-llm-apps):
// round 1 = same brief to every critic, none sees another; round 2 = each critic sees the OTHER findings,
// anonymised and shuffled, and answers UPHOLD / REJECT / CONCEDE / MISSED; findings with both an UPHOLD and
// a REJECT are CONTESTED and shown first. Written fresh for this app (no code copied).
// Works offline (rule critics built on the QA army's audit) or with the AI the app already uses (online / PC Ollama).
import { layout, clipDur } from './timeline.js';

export const CRITICS = [
  { id: 'hook', icon: '🪝', name: 'Hook critic', areas: ['viral'], brief: 'You judge only the first 3 seconds: would a stranger stop scrolling? Hook text, first image, first sound.' },
  { id: 'visual', icon: '🎨', name: 'Visual critic', areas: ['colour', 'edit'], brief: 'You judge picture: colour, exposure, framing (faces in frame), cut rhythm, repeated shots, transitions.' },
  { id: 'sound', icon: '🎧', name: 'Sound critic', areas: ['audio'], brief: 'You judge sound: music level, loudness, clip sound fighting the music, lip-sync, SFX on cuts.' },
  { id: 'brand', icon: '🩸', name: 'Brand critic', areas: ['brand', 'text'], brief: 'You judge Bleeding Debts 316 brand rules: name spelling, logo, site line bleedingdebts316.com, Nunito, black/white/red/gold, true facts, AI label.' },
  { id: 'viewer', icon: '📱', name: 'First-time viewer', areas: ['viral', 'text'], brief: 'You are a fan seeing this on a phone for the first time: what confuses you, what is too small to read, where would you swipe away, what makes you comment or share.' },
];
export const LABELS = ['UPHOLD', 'REJECT', 'CONCEDE', 'MISSED'];

/** A short, model-friendly description of the edit (no file names beyond the song title). */
export function editSummary(P, issues = []) {
  const L = layout(P), cuts = P.video.map(clipDur), lyr = (t) => !!t.lyric || /lyric/.test(t.style), hook = P.text.filter((t) => t.start < 3 && !lyr(t)).map((t) => t.text);
  const song = P.audio.find((a) => a.kind === 'music'); const sm = song ? P.media[song.media] : null;
  return {
    aspect: P.aspect, seconds: +L.duration.toFixed(1), clips: P.video.length, avgCut: +(cuts.reduce((a, b) => a + b, 0) / Math.max(1, cuts.length)).toFixed(2),
    firstCut: +(cuts[0] || 0).toFixed(2), hook, lyricLines: P.text.filter(lyr).length, otherText: P.text.filter((t) => !lyr(t)).map((t) => t.text).slice(0, 8),
    look: P.filter?.id, effects: P.effects.length, sfx: P.audio.filter((a) => a.kind === 'sfx').length, music: sm ? { title: sm.name.replace(/\.\w+$/, ''), bpm: sm.analysis?.bpm, vol: song.vol } : null,
    lipSynced: P.video.filter((c) => c.lip).length, logo: !P.noLogo, caption: (P.caption || '').slice(0, 200),
    qa: issues.map((i) => `${i.area}: ${i.name}: ${i.msg}`).slice(0, 25),
  };
}

/** Offline critic: the QA army's findings in its areas, plus a few judgement rules of its own. */
export function ruleReview(critic, s, issues = []) {
  const f = issues.filter((i) => critic.areas.includes(i.area)).map((i) => ({ key: i.id || i.name, text: `${i.name}: ${i.msg}`, sev: i.fix ? 'fix' : i.sev || 'warn' }));
  const add = (key, text, sev = 'warn') => { if (!f.some((x) => x.key === key)) f.push({ key, text, sev }); };
  if (critic.id === 'hook') { if (!s.hook.length) add('no-hook', 'No hook text in the first 3 s: a silent opener loses most viewers.'); if (s.firstCut > 2.5) add('slow-open', `First shot lasts ${s.firstCut} s: cut by 1.5-2 s so the opening moves.`); }
  if (critic.id === 'visual' && s.aspect === '9:16' && s.avgCut > 4 && s.seconds < 40) add('slow-cuts', `Average shot ${s.avgCut} s is slow for a short: 1-2.5 s keeps energy up.`, 'tip');
  if (critic.id === 'sound' && !s.music) add('no-music', 'No song on the timeline: the edit runs on the clips\' own sound.', 'tip');
  if (critic.id === 'brand' && !/bleedingdebts316\.com/i.test(s.caption) && !s.otherText.some((t) => /bleedingdebts316/i.test(t))) add('site-line', 'Site line bleedingdebts316.com is missing from the caption and the screen.');
  if (critic.id === 'viewer') { if (s.seconds > 60 && s.aspect === '9:16') add('too-long', `${Math.round(s.seconds)} s is long for Reels/TikTok: most people swipe before 30 s.`, 'tip'); if (!/\?/.test(s.caption)) add('no-question', 'Caption asks no question: a question drives comments.', 'tip'); }
  return f;
}

let seedN = 1; const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/**
 * Run the panel. ask(system, user) -> parsed JSON or null (null = offline: rule critics, rule rebuttals).
 * Returns { findings: [{ id, by, text, sev, positions: [{ by, label, note }], status: 'contested'|'agreed'|'single' }], ai }.
 */
export async function runPanel(P, issues, ask = null, { seed = 1, rebut = true } = {}) {
  seedN = seed; const s = editSummary(P, issues); let ai = false;
  // round 1: same brief, in parallel, nobody sees anybody else
  const r1 = await Promise.all(CRITICS.map(async (c) => {
    if (ask) {
      const j = await ask(`${c.brief} Review this short-video edit for the band Bleeding Debts 316. Only point out real problems you can see in the data; do not invent facts. JSON {"findings":[{"text":"...","sev":"fix|warn|tip"}]} with at most 4 findings.`, JSON.stringify(s)).catch(() => null);
      if (Array.isArray(j?.findings)) { ai = true; return { c, list: j.findings.filter((x) => x?.text).slice(0, 4).map((x, i) => ({ key: `${c.id}${i}`, text: String(x.text).slice(0, 240), sev: ['fix', 'warn', 'tip'].includes(x.sev) ? x.sev : 'warn' })) }; }
    }
    return { c, list: ruleReview(c, s, issues) };
  }));
  const findings = []; for (const { c, list } of r1) list.forEach((x, i) => findings.push({ id: `${c.id}-${i + 1}`, by: c.id, key: x.key, text: x.text, sev: x.sev, positions: [] }));
  if (rebut && findings.length) {
    await Promise.all(CRITICS.map(async (c) => {
      const others = shuffle(findings.filter((f) => f.by !== c.id)); const letters = new Map(); others.forEach((f, i) => letters.set(`F${i + 1}`, f));
      let pos = null;
      if (ask && ai) {
        const j = await ask(`${c.brief} Other reviewers (anonymous) made the findings below. For each one inside your field, answer with a label: UPHOLD (it is right), REJECT (it is wrong: say why), CONCEDE (you missed it), MISSED is for a new problem nobody raised (ref "new"). Do not concede just because someone disagreed; do not invent agreement. JSON {"positions":[{"ref":"F1","label":"UPHOLD","note":"..."}]}`,
          JSON.stringify({ edit: s, findings: [...letters].map(([ref, f]) => ({ ref, text: f.text })) })).catch(() => null);
        if (Array.isArray(j?.positions)) pos = j.positions;
      }
      if (!pos) { // offline rebuttal: a critic upholds a finding its own rules also raised, rejects nothing it cannot check
        const mine = new Set(ruleReview(c, s, issues).map((x) => x.key));
        pos = [...letters].filter(([, f]) => mine.has(f.key)).map(([ref]) => ({ ref, label: 'UPHOLD', note: 'my checks found it too' }));
      }
      for (const p of pos) {
        const label = String(p.label || '').toUpperCase(); if (!LABELS.includes(label)) continue;
        if (label === 'MISSED' || p.ref === 'new') { if (p.note) findings.push({ id: `${c.id}-m${findings.length}`, by: c.id, key: `missed-${findings.length}`, text: String(p.note).slice(0, 240), sev: 'warn', positions: [] }); continue; }
        const f = letters.get(String(p.ref).trim()); if (f) f.positions.push({ by: c.id, label, note: String(p.note || '').slice(0, 200) });
      }
    }));
  }
  for (const f of findings) {
    const up = f.positions.filter((p) => p.label === 'UPHOLD' || p.label === 'CONCEDE').length, rej = f.positions.filter((p) => p.label === 'REJECT').length;
    f.status = up && rej ? 'contested' : rej && !up ? 'rejected' : up ? 'agreed' : 'single';
  }
  const order = { contested: 0, agreed: 1, single: 2, rejected: 3 }, sevO = { fix: 0, warn: 1, tip: 2 };
  findings.sort((a, b) => order[a.status] - order[b.status] || sevO[a.sev] - sevO[b.sev]);
  return { findings, ai, summary: s };
}
