// Prompt-to-Edit: plain English -> validated op list -> Edit Graph mutation.
// Local Ollama (default qwen3:8b) writes the ops; a deterministic parser covers the common phrases
// and is the fallback when Ollama is offline. Ops are validated before they touch the graph.
import { ASPECTS, isOutput, NAMED_RES } from './util.mjs';
import { CAPTION_STYLES, TITLE_PRESETS } from './graph.mjs';

export const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen3:8b';

const OPS_DOC = `Ops (JSON objects, field "op"):
setLut {lut:"pack or name words", target?, intensity?0..1}
flash {target, every?:"beat"|"downbeat"}
zoomPunch {target, amount?0.02..0.4}
shake {target, amount?0..1}
speedRamp {target, from:0.1..8, to:0.1..8, curve?:"ease"|"linear"}
captions {style:"${CAPTION_STYLES.join('"|"')}", position:"center"|"bottom"|"top", enabled?:bool}
setOutputs {aspects:[${Object.keys(ASPECTS).map((a) => `"${a}"`).join(',')} or any "WIDTHxHEIGHT" like "2160x3840"]}
text {kind:"hook"|"caption"|"text"|"description"|"cta"|"title", text, anchor?:"top"|"center"|"bottom"|"top-left"|"top-right"|"bottom-left"|"bottom-right"|"left"|"right"|"upper-third"|"lower-third", pos?:{x:0..1,y:0..1}, start?, duration?, at?:"start"|"end"|section, size?:0.01..0.3 (fraction of height), color?:"red"|"gold"|"white"|"#rrggbb"}
moveText {match:"text substring"|"captions", anchor?|pos?}
removeText {match}
logo {enabled?, position?:anchor, pos?:{x,y}, width?:0.03..0.8, grow?:factor, opacity?:0..1, rotate?:degrees}
style {match:"hook"|"title"|"cta"|"description"|"caption"|"captions"|"text substring"|id, color?, box?:"none"|color, outline?, font?:"heavy"|"bold"|"body", grow?:factor, size?, opacity?:0..1, rotate?:degrees, anim?:"pop"|"fade"|"slide"|"zoom"|"none", pos?, anchor?, start?, end?}
endCard {enabled, text?}
grade {exposure?-1..1, temperature?-1..1, saturation?0..2, contrast?0.5..2, grain?0..1, glow?0..1, vignette?0..1}
addSfx {category:"riser"|"hit"|"whoosh"|"glitch"|"bass-drop"|"crackle", at:"cuts"|"sections", gain?}
title {text, start, duration, preset:"${TITLE_PRESETS.join('"|"')}"}
trim {start, end}
target is "all" or {section:"intro"|"verse"|"chorus"|"drop"|"solo"|"break"|"outro"} or {range:[startSec,endSec]}.`;

export function systemPrompt(g, registry) {
  const packs = [...new Set((registry?.luts || []).map((l) => l.pack))].join(', ');
  const secs = (g.music?.sections || []).map((s) => `${s.label} ${Math.round(s.start)}-${Math.round(s.end)}s`).join('; ');
  return `You translate a music-video editor's instruction into edit operations. Reply with JSON only: {"ops":[...]}.
${OPS_DOC}
LUT packs available: ${packs || 'none'}.
Song sections (song time): ${secs || 'no song'}. Timeline length ${Math.round(g.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / c.speed), 0))}s. Mode ${g.mode}. Outputs ${g.outputs.join(', ')}.
Use only the ops listed. Never invent files. If unsure, return {"ops":[]}.`;
}

/** Ask Ollama (format=json). Throws if unreachable so the caller can fall back. */
export async function ollamaOps(text, g, registry, { timeoutMs = 60000 } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: OLLAMA_MODEL, stream: false, format: 'json', options: { temperature: 0 }, think: false,
        messages: [{ role: 'system', content: systemPrompt(g, registry) }, { role: 'user', content: text }] }),
    });
    if (!r.ok) throw new Error(`ollama ${r.status}`);
    const j = await r.json();
    const parsed = JSON.parse(j.message?.content || '{}');
    return sanitizeOps(parsed.ops || []);
  } finally { clearTimeout(t); }
}

const OPS = new Set(['style', 'setLut', 'flash', 'zoomPunch', 'shake', 'speedRamp', 'captions', 'setOutputs', 'grade', 'addSfx', 'title', 'trim', 'text', 'moveText', 'removeText', 'logo', 'endCard']);
/** Drop anything that is not a known op with sane fields (LLM output is untrusted). */
export function sanitizeOps(ops) {
  if (!Array.isArray(ops)) return [];
  return ops.filter((o) => o && typeof o === 'object' && OPS.has(o.op)).map((o) => {
    const c = { ...o };
    if (c.target && c.target !== 'all' && typeof c.target === 'object') {
      c.target = c.target.section ? { section: String(c.target.section).toLowerCase() } : Array.isArray(c.target.range) ? { range: c.target.range.slice(0, 2).map(Number) } : 'all';
    } else if (typeof c.target === 'string' && c.target !== 'all') c.target = { section: c.target.toLowerCase() };
    if (c.op === 'setOutputs') c.aspects = (c.aspects || []).map((a) => NAMED_RES[a] || a).filter(isOutput);
    if (c.text) c.text = String(c.text).slice(0, 120);
    return c;
  }).slice(0, 20);
}

const SECTION_WORDS = [['guitar solo', 'solo'], ['solo', 'solo'], ['chorus', 'chorus'], ['hook', 'chorus'], ['drop', 'drop'], ['verse', 'verse'], ['intro', 'intro'], ['outro', 'outro'], ['bridge', 'break'], ['breakdown', 'break'], ['break', 'break']];

/** Deterministic parser: splits the sentence into clauses and maps each to ops. */
export function ruleOps(text, registry) {
  const ops = [];
  // quoted texts first: 'add hook "No label. No budget." at the top for 3s'
  const quoteRe = /\b(hook|caption|text|description|cta|title|subtitle|message|headline)\s*[:=]?\s*["“']([^"”']{1,300})["”']([^"“,;]*)/gi;
  for (const m of text.matchAll(quoteRe)) {
    const kindWord = m[1].toLowerCase();
    const kind = { subtitle: 'caption', message: 'text', headline: 'hook' }[kindWord] || kindWord;
    const op = { op: 'text', kind, text: m[2].trim(), ...parsePlacement(m[3]) };
    ops.push(op);
  }
  const s = text.toLowerCase().replace(/["“][^"”]*["”]/g, ' ');
  // any resolution: "4k vertical", "1080p", "2160x3840", "720p square"
  const res = [];
  for (const m of s.matchAll(/(\d{3,4})\s*[x×]\s*(\d{3,4})/g)) res.push(`${m[1]}x${m[2]}`);
  for (const m of s.matchAll(/\b(4k|2k|1080p|720p)\b(\s+(vertical|portrait|reel|square))?/g)) res.push(NAMED_RES[m[3] === 'square' ? 'square-4k' : m[3] ? `${m[1]}-vertical` : m[1]] || NAMED_RES[m[1]]);
  if (res.length) ops.push({ op: 'setOutputs', aspects: res.filter(Boolean) });
  if (/\b(no|remove|hide|without)\s+(the\s+)?logo/.test(s)) ops.push({ op: 'logo', enabled: false });
  else if (/logo/.test(s)) {
    const tail = s.slice(s.indexOf('logo')).split(/[,;]/)[0], pl = parsePlacement(tail), st = parseLook(tail);
    ops.push({ op: 'logo', enabled: true, ...(pl.pos ? { pos: pl.pos } : pl.anchor ? { position: pl.anchor } : {}), ...(st.grow ? { grow: st.grow } : {}), ...(st.opacity != null ? { opacity: st.opacity } : {}), ...(st.rotate != null ? { rotate: st.rotate } : {}) });
  }
  // restyle existing text: "make the hook gold and bigger", "rotate the title 10 degrees", "lyrics smaller in red"
  if (!/["“”]/.test(s)) for (const m of s.matchAll(/\b(?:make|turn|set|change|rotate|tilt|fade|style|resize)\s+(?:the\s+|all\s+)?(hooks?|titles?|cta|call to action|descriptions?|captions?|lyrics|texts?)\b([^,;]*)/g)) {
    const look = parseLook(m[0]), what = m[1].replace(/s$/, '').replace('call to action', 'cta');
    const match = what === 'lyric' || what === 'lyrics' || what === 'caption' && /lyric/.test(s) ? 'captions' : what === 'text' ? undefined : what;
    if (Object.keys(look).length) ops.push({ op: 'style', ...(match ? { match } : {}), ...look });
  }
  if (/\b(no|remove|without)\s+(the\s+)?end ?card/.test(s)) ops.push({ op: 'endCard', enabled: false });
  const mv = s.match(/move (?:the )?(captions|lyrics|hook|title|cta|description)\b(.*)/);
  if (mv) ops.push({ op: 'moveText', match: mv[1] === 'lyrics' ? 'captions' : mv[1], ...parsePlacement(mv[2]) });
  const clauses = s.split(/,|;|\band\b|\bthen\b|\.(?!\d)/).map((c) => c.trim()).filter(Boolean);
  let lastTarget = 'all';
  const packs = [...new Set((registry?.luts || []).map((l) => l.pack.toLowerCase()))];
  const lutWords = (registry?.luts || []).flatMap((l) => `${l.pack} ${l.name}`.toLowerCase().split(/\s+/)).filter((w) => w.length > 3 && !/luts?$/.test(w));
  for (const c0 of clauses) {
    // effect words inside a LUT's own name ("Mono Punch") must not trigger the effect
    const c = /lut/.test(c0) ? c0.replace(new RegExp(`\\b(${[...new Set(lutWords)].map((w) => w.replace(/[^a-z0-9]/g, '')).filter(Boolean).join('|') || 'zzz'})\\b`, 'g'), '') : c0;
    const sec = SECTION_WORDS.find(([w]) => c.includes(w));
    const range = c.match(/(\d+(?:\.\d+)?)\s*(?:s|sec)?\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*s/);
    const target = range ? { range: [+range[1], +range[2]] } : sec ? { section: sec[1] } : /\b(it|them|those|these)\b/.test(c) ? lastTarget : 'all';
    if (target !== 'all') lastTarget = target;
    if (/flash|strobe/.test(c)) ops.push({ op: 'flash', target, every: /beat|hit/.test(c) ? 'beat' : undefined });
    if (/lut|grade it|look\b/.test(c)) {
      const names = (registry?.luts || []).map((l) => l.name.toLowerCase());
      const pack = packs.find((p) => c0.includes(p.replace(/\s*luts?$/, ''))) || names.find((n) => c0.includes(n)) || c0.match(/(?:with|apply|use)\s+(?:the\s+)?([a-z0-9 ]+?)\s+lut/)?.[1];
      if (pack) ops.push({ op: 'setLut', lut: pack, target: sec || range ? target : 'all' });
    }
    if (/zoom|punch/.test(c)) ops.push({ op: 'zoomPunch', target, amount: /heavy|hard|big/.test(c) ? 0.2 : 0.12 });
    if (/shake/.test(c)) ops.push({ op: 'shake', target, amount: /heavy|hard/.test(c) ? 0.8 : 0.4 });
    if (/speed ?ramp|slow.?mo|slow motion|slow down/.test(c)) ops.push({ op: 'speedRamp', target, from: 1, to: /super|very/.test(c) ? 0.3 : 0.5 });
    if (/speed up|fast.?forward/.test(c)) ops.push({ op: 'speedRamp', target, from: 1, to: 2 });
    if (/lyric|caption|subtitle/.test(c) && !/title|move/.test(c) && !ops.some((o) => o.op === 'text') && !(/\b(make|turn|set|change|rotate|tilt|fade|style|resize)\b/.test(c) && !/\b(add|karaoke|kinetic|clean|subtitles?)\b/.test(c))) {
      const style = /karaoke/.test(c) ? 'karaoke' : /heavy|big|bold|kinetic/.test(c) ? 'heavy' : /clean|simple/.test(c) ? 'clean' : 'pop';
      ops.push({ op: 'captions', style, position: /bottom/.test(c) ? 'bottom' : /top/.test(c) ? 'top' : 'center', enabled: !/remove|no |hide/.test(c) });
    }
    const aspects = [...c.matchAll(/(9:16|16:9|1:1|4:5)/g)].map((m) => m[1]);
    if (/vertical|reels?|tiktok|shorts/.test(c) && !/\b(4k|2k|1080p|720p)\s+vertical/.test(c)) aspects.push('9:16');
    if (/square/.test(c)) aspects.push('1:1');
    if (/landscape|youtube|widescreen/.test(c)) aspects.push('16:9');
    if (aspects.length && /export|render|output|make|format|and/.test(s)) ops.push({ op: 'setOutputs', aspects });
    if (/\b(4k|1080p|720p|2k)\b|\d{3,4}\s*[x×]\s*\d{3,4}/.test(c) && !aspects.length) { /* handled above */ }
    if (/grain/.test(c)) ops.push({ op: 'grade', grain: /no grain|remove/.test(c) ? 0 : /heavy|more/.test(c) ? 0.6 : 0.3 });
    if (/glow|halation|bloom/.test(c)) ops.push({ op: 'grade', glow: /no |remove/.test(c) ? 0 : 0.4 });
    if (/vignette/.test(c)) ops.push({ op: 'grade', vignette: /no |remove/.test(c) ? 0 : 0.5 });
    if (/brighter|lift/.test(c)) ops.push({ op: 'grade', exposure: 0.3 });
    if (/darker/.test(c)) ops.push({ op: 'grade', exposure: -0.3 });
    if (/warmer/.test(c)) ops.push({ op: 'grade', temperature: 0.5 });
    if (/cooler|colder/.test(c)) ops.push({ op: 'grade', temperature: -0.5 });
    const sfx = c.match(/\b(riser|risers|whoosh|whooshes|hit|hits|impacts?|glitch|glitches|bass drop)\b/);
    if (sfx && /add|layer|put|sfx|sound/.test(c)) {
      const cat = /riser/.test(sfx[1]) ? 'riser' : /whoosh/.test(sfx[1]) ? 'whoosh' : /glitch/.test(sfx[1]) ? 'glitch' : /bass/.test(sfx[1]) ? 'bass-drop' : 'hit';
      ops.push({ op: 'addSfx', category: cat, at: /section|drop|chorus/.test(c) || cat === 'riser' ? 'sections' : 'cuts' });
    }
  }
  // merge duplicate setOutputs into one
  const outs = ops.filter((o) => o.op === 'setOutputs');
  const merged = ops.filter((o) => o.op !== 'setOutputs');
  if (outs.length) merged.push({ op: 'setOutputs', aspects: [...new Set(outs.flatMap((o) => o.aspects))] });
  const seen = new Set();
  return sanitizeOps(merged.filter((o) => { const k = JSON.stringify(o); if (seen.has(k)) return false; seen.add(k); return true; }));
}

/** Ollama first (if reachable), rules as fallback; reports which engine answered. */
export async function promptToOps(text, g, registry, { preferRules = false } = {}) {
  if (!preferRules) {
    try { const ops = await ollamaOps(text, g, registry); if (ops.length) return { ops, engine: `ollama:${OLLAMA_MODEL}` }; }
    catch { /* offline or bad JSON: fall through */ }
  }
  return { ops: ruleOps(text, registry), engine: 'rules' };
}

/** Small helper for generators (social copy, B-roll keywords). Returns null when Ollama is offline. */
export async function ollamaJson(system, user, { timeoutMs = 45000 } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${OLLAMA_URL}/api/chat`, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: OLLAMA_MODEL, stream: false, format: 'json', think: false, options: { temperature: 0.7 }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    if (!r.ok) return null;
    return JSON.parse((await r.json()).message?.content || 'null');
  } catch { return null; } finally { clearTimeout(t); }
}

/** "at the top", "bottom left", "at 20% 80%", "x 0.3 y 0.7", "for 4s", "from 3s", "at the end", "big", "in gold". */
/** Look words -> style fields: colours, box, size change, rotation, opacity, font weight, animation. */
export function parseLook(t = '') {
  const s = String(t).toLowerCase(), o = {};
  const box = s.match(/\b(red|gold|white|black|#[0-9a-f]{6})\s+(?:box|background|bg)\b/) || s.match(/\b(?:box|background)\s+(?:in\s+)?(red|gold|white|black|#[0-9a-f]{6})\b/);
  if (/\bno (box|background)\b/.test(s)) o.box = 'none'; else if (box) o.box = box[1];
  const out = s.match(/\b(red|gold|white|black|#[0-9a-f]{6})\s+outline\b/); if (out) o.outline = out[1];
  const col = s.replace(box?.[0] || '\u0000', '').replace(out?.[0] || '\u0000', '').match(/\b(red|gold|white|black|#[0-9a-f]{6})\b/); if (col) o.color = col[1];
  if (/\b(huge|giant|much bigger)\b/.test(s)) o.grow = 1.8; else if (/\b(bigger|larger)\b/.test(s)) o.grow = 1.3; else if (/\b(much smaller|tiny)\b/.test(s)) o.grow = 0.5; else if (/\bsmaller\b/.test(s)) o.grow = 0.75;
  const rot = s.match(/(?:rotate|tilt)\w*\b[^\d-]*(-?\d{1,3})/); if (rot) o.rotate = +rot[1] * (/\b(left|anti|counter)/.test(s) ? -1 : 1); else if (/\b(tilt|tilted)\b/.test(s)) o.rotate = -8; else if (/\bstraight(en)?\b/.test(s)) o.rotate = 0;
  const op = s.match(/(\d{1,3})\s*%\s*(?:opacity|opaque|visible)/); if (op) o.opacity = Math.min(1, +op[1] / 100); else if (/\b(transparent|see-through|faded|subtle)\b/.test(s)) o.opacity = 0.6; else if (/\bsolid\b/.test(s)) o.opacity = 1;
  if (/\b(thin|thinner|lighter|regular)\b/.test(s)) o.font = 'body'; else if (/\b(heavier|black weight|bolder)\b/.test(s)) o.font = 'heavy';
  const an = s.match(/\b(pop|fade|slide|zoom)(?:s|ing)?\s+in\b|\bno animation\b/); if (an) o.anim = an[1] || 'none';
  return o;
}

export function parsePlacement(t = '') {
  const o = {};
  const s = String(t).toLowerCase();
  const pct = s.match(/(\d{1,3})\s*%\s*[,/ ]\s*(\d{1,3})\s*%/) || s.match(/x\s*[=:]?\s*(0?\.\d+|\d{1,3}%?)\s*[, ]+y\s*[=:]?\s*(0?\.\d+|\d{1,3}%?)/);
  if (pct) { const f = (v) => (String(v).includes('.') && +v <= 1 ? +v : parseFloat(v) / 100); o.pos = { x: f(pct[1]), y: f(pct[2]) }; }
  else {
    const order = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'upper-third', 'lower-third', 'top', 'bottom', 'center', 'middle', 'left', 'right'];
    const norm = s.replace(/top left|upper left/, 'top-left').replace(/top right|upper right/, 'top-right').replace(/bottom left|lower left/, 'bottom-left').replace(/bottom right|lower right/, 'bottom-right').replace(/upper third/, 'upper-third').replace(/lower third/, 'lower-third').replace(/centre/, 'center');
    const a = order.find((k) => new RegExp(`\\b${k}\\b`).test(norm));
    if (a) o.anchor = a;
  }
  const dur = s.match(/for\s+(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)\b/); if (dur) o.duration = +dur[1];
  const st = s.match(/(?:from|at|starting at)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)\b/); if (st) o.start = +st[1];
  if (/at the end|at end|on the end|last seconds/.test(s)) o.at = 'end';
  else { const sec = s.match(/(?:on|in|during) the (chorus|drop|intro|verse|outro|solo)/); if (sec) o.at = sec[1]; }
  if (/\b(huge|giant)\b/.test(s)) o.size = 0.12; else if (/\b(big|large)\b/.test(s)) o.size = 0.09; else if (/\b(small|tiny)\b/.test(s)) o.size = 0.035;
  const col = s.match(/\b(?:in|colou?r)\s+(red|gold|white|black|#[0-9a-f]{6})\b/); if (col) o.color = col[1];
  return o;
}
