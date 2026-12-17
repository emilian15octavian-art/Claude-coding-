// ASS subtitle generator (rendered by libass inside FFmpeg) for every text on the video:
// lyrics, captions, hooks, descriptions, CTAs, Fusion-style titles and the brand end card.
// Brand kit (site font Nunito, red/gold, styles) comes from lib/brand.mjs. Any resolution:
// all sizes scale with the short side of the frame; positions are anchors or x/y fractions.
import { groupLines } from './lyrics.mjs';
import { clipDur } from './graph.mjs';
import { assColor } from './brand.mjs';

const t = (s) => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
const esc = (s) => String(s).replace(/\\/g, '＼').replace(/[{}]/g, '').replace(/\r?\n/g, '\\N');

/** Named anchors -> {x, y} fractions + ASS alignment. Vertical frames keep clear of platform UI
 *  (bottom ~20 % holds captions/buttons on Reels/TikTok/Shorts, right edge holds the action icons). */
export function anchorPos(anchor, { w, h }) {
  const vertical = h > w * 1.2;
  // non-vertical top sits below the brand logo
  const yTop = vertical ? 0.14 : 0.2, yBot = vertical ? 0.74 : 0.88, xL = 0.08, xR = vertical ? 0.84 : 0.92;
  const map = {
    top: [0.5, yTop, 8], center: [0.5, 0.5, 5], middle: [0.5, 0.5, 5], bottom: [0.5, yBot, 2],
    'top-left': [xL, yTop, 7], 'top-right': [xR, yTop, 9], 'bottom-left': [xL, yBot, 1], 'bottom-right': [xR, yBot, 3],
    left: [xL, 0.5, 4], right: [xR, 0.5, 6], 'upper-third': [0.5, 0.33, 5], 'lower-third': [0.5, 0.66, 5],
  };
  const [x, y, an] = map[anchor] || map.center;
  return { x, y, an };
}

/** Where to draw: explicit {x,y} fractions (0..1) win over an anchor name. */
export function placement(o, size, fallback = 'center') {
  if (o.pos && Number.isFinite(+o.pos.x) && Number.isFinite(+o.pos.y)) {
    const x = Math.min(1, Math.max(0, +o.pos.x)), y = Math.min(1, Math.max(0, +o.pos.y));
    return { x, y, an: 5 };
  }
  return anchorPos(o.anchor || fallback, size);
}

export function buildAss(g, { w, h }, { words = [], brand, total = 0 } = {}) {
  const s = Math.min(w, h) / 1080; // 1.0 at 1080x1920 and 1920x1080, 2.0 at 4K
  const B = brand || { fonts: { heavy: 'Arial Black', bold: 'Arial', body: 'Arial' }, colors: { red: '#e5383b', gold: '#ffd166' }, captions: {}, lyrics: {}, hook: {}, cta: {} };
  const C = (c, a = 0) => assColor(c, B, a);
  const sz = (px) => Math.max(8, Math.round(px * s));
  const lyricMode = g.mode === 'mv' || (g.captions?.source === 'lyrics');
  const cap = lyricMode ? { ...B.captions, ...B.lyrics } : B.captions;
  const fill = C(g.captions?.fill || cap.fill || 'white'), active = C(g.captions?.active || cap.active || 'gold'), outline = C(cap.outline || 'black');
  const styles = [
    // Name,Font,Size,Primary,Secondary,Outline,Back,Bold,Italic,U,S,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Align,ML,MR,MV,Enc
    `Style: Heavy,${B.fonts.heavy},${sz(112)},${fill},${active},${outline},&H96000000,0,0,0,0,100,100,1,0,1,${sz(7)},${sz(3)},5,${sz(60)},${sz(60)},0,1`,
    `Style: Pop,${B.fonts.heavy},${sz(88)},${fill},${active},${outline},&H80000000,0,0,0,0,100,100,0,0,1,${sz(6)},${sz(3)},5,${sz(60)},${sz(60)},0,1`,
    `Style: Clean,${B.fonts.bold},${sz(58)},${fill},${fill},&H00000000,&H64000000,0,0,0,0,100,100,0,0,3,${sz(14)},0,2,${sz(80)},${sz(80)},0,1`,
    `Style: Hook,${B.fonts.heavy},${sz(84)},${C(B.hook?.fill || 'white')},${C(B.hook?.fill || 'white')},${C(B.hook?.box || 'red')},${C(B.hook?.box || 'red')},0,0,0,0,100,100,0,0,3,${sz(18)},0,8,${sz(70)},${sz(70)},0,1`,
    `Style: Desc,${B.fonts.bold},${sz(46)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H8C000000,0,0,0,0,100,100,0,0,3,${sz(16)},0,5,${sz(70)},${sz(70)},0,1`,
    `Style: Cta,${B.fonts.heavy},${sz(64)},${C(B.cta?.fill || 'black')},${C(B.cta?.fill || 'black')},${C(B.cta?.box || 'gold')},${C(B.cta?.box || 'gold')},0,0,0,0,100,100,1,0,3,${sz(16)},0,5,${sz(60)},${sz(60)},0,1`,
    `Style: Title,${B.fonts.heavy},${sz(124)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,8,0,1,0,${sz(6)},5,${sz(40)},${sz(40)},0,1`,
    `Style: Credit,${B.fonts.bold},${sz(52)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,12,0,1,0,${sz(3)},5,${sz(40)},${sz(40)},0,1`,
    `Style: Box,${B.fonts.heavy},${sz(80)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,3,${sz(16)},0,5,${sz(60)},${sz(60)},0,1`,
    `Style: Lower,${B.fonts.heavy},${sz(54)},&H00FFFFFF,&H00FFFFFF,${C('red')},${C('red')},0,0,0,0,100,100,1,0,3,${sz(18)},0,1,${sz(60)},${sz(40)},0,1`,
  ];
  const ev = [];
  const add = (start, end, style, text, layer = 0) => end > start && ev.push(`Dialogue: ${layer},${t(start)},${t(end)},${style},,0,0,0,,${text}`);
  const at = (p) => `\\an${p.an}\\pos(${Math.round(p.x * w)},${Math.round(p.y * h)})`;
  const sizeTag = (o, base) => (o.size ? `\\fs${Math.round(base * (+o.size / 0.06) * s)}` : ''); // size = fraction of frame height
  const colorTag = (o) => (o.color ? `\\c${C(o.color)}&` : '');

  // Lyrics / captions (word timing already on the timeline)
  if (words.length && g.captions?.enabled !== false) {
    const style = g.captions.style;
    const p = placement(g.captions, { w, h }, g.captions.position || cap.position || 'center');
    const gc = g.captions, base = style === 'heavy' ? 112 : style === 'clean' ? 58 : 88;
    // lyric block look (dragged / resized / restyled on the phone)
    const lk = `${gc.font && B.fonts[gc.font] ? `\\fn${B.fonts[gc.font]}` : ''}${gc.size ? `\\fs${Math.round(base * (gc.size / 0.06) * s)}` : ''}${gc.rotate ? `\\frz${-gc.rotate}` : ''}`;
    const fadeA = gc.opacity !== undefined && gc.opacity < 1 ? `\\alpha&H${Math.round((1 - gc.opacity) * 255).toString(16).padStart(2, '0').toUpperCase()}&` : '';
    const lines = groupLines(words, style === 'heavy' ? 14 : style === 'clean' ? 40 : 20);
    for (const [li, line] of lines.entries()) {
      const end = Math.min(line.end + 0.25, lines[li + 1]?.start ?? Infinity); // never overlap the next line
      if (style === 'karaoke') {
        const parts = line.words.map((x, i) => { const nx = line.words[i + 1]; const d = Math.max(5, Math.round(((nx ? nx.start : x.end) - x.start) * 100)); return `{\\kf${d}}${esc(x.w)}`; });
        // karaoke sweep fills from Secondary (active colour) to Primary; swap so sung words light up
        add(line.start - 0.15, end, 'Pop', `{${at(p)}${lk}${fadeA}\\fad(80,120)\\1c${active}&\\2c${fill}&}${parts.join(' ')}`);
      } else if (style === 'clean') add(line.start, end, 'Clean', `{${at(p)}${lk}${fadeA}\\fad(100,100)}${esc(line.text)}`);
      else {
        line.words.forEach((x, i) => {
          const next = line.words[i + 1]?.start ?? end;
          const shown = line.words.map((y, k) => (k < i ? esc(y.w) : k === i ? `{\\c${active}&\\fscx118\\fscy118\\t(0,90,\\fscx100\\fscy100)}${esc(y.w)}{\\c${fill}&}` : `{\\alpha&HFF&}${esc(y.w)}{\\alpha&H00&}`)).join(' ');
          add(x.start, next, style === 'heavy' ? 'Heavy' : 'Pop', `{${at(p)}${lk}}${shown}`);
        });
      }
    }
  }
  // Every other on-video text layer: hooks, captions, descriptions, CTAs, titles. Each layer can
  // override font, size, colour, box, outline, opacity, rotation and animation (set by drag/edit on the phone).
  const cx = Math.round(w / 2), cy = Math.round(h / 2);
  const KIND = {
    hook: { style: 'Hook', base: 84, anchor: B.hook?.position || 'top', anim: 'pop', layer: 3 },
    text: { style: 'Pop', base: 88, anchor: 'center', anim: 'fade', layer: 3 },
    caption: { style: 'Pop', base: 88, anchor: 'center', anim: 'fade', layer: 3 },
    description: { style: 'Desc', base: 46, anchor: 'lower-third', anim: 'fade', layer: 3 },
    cta: { style: 'Cta', base: 64, anchor: 'bottom', anim: 'pop', layer: 3 },
    'kinetic-pop': { style: 'Heavy', base: 112, anchor: 'center', anim: 'pop', layer: 2 },
    'movie-title': { style: 'Title', base: 124, anchor: 'center', anim: 'zoom', layer: 2 },
  };
  const BOXED = new Set(['Hook', 'Desc', 'Cta', 'Lower', 'Box', 'Clean']);
  const ms = (x) => Math.round(x * 1000);
  const animTags = (a, o, p) => {
    const d = o.end - o.start;
    switch (a) {
      case 'none': return '';
      case 'fade': return '\\fad(150,150)';
      case 'pop': return '\\fscx70\\fscy70\\t(0,140,\\fscx104\\fscy104)\\t(140,220,\\fscx100\\fscy100)\\fad(0,150)';
      case 'zoom': return `\\fad(500,400)\\fscx92\\fscy92\\t(0,${ms(d)},\\fscx104\\fscy104)`;
      case 'slide': return `\\fad(150,200)\\move(${Math.round(p.x * w - w * 0.25)},${Math.round(p.y * h)},${Math.round(p.x * w)},${Math.round(p.y * h)},0,280)`;
      default: return '';
    }
  };
  /** Per-layer look: font, size, colours, box, opacity, rotation. Returns [style, tags]. */
  const look = (o, style, base) => {
    let tg = '';
    let st = style;
    const wantBox = o.box && o.box !== 'none';
    if (wantBox && !BOXED.has(st)) st = 'Box';
    if (o.font && B.fonts[o.font]) tg += `\\fn${B.fonts[o.font]}`;
    tg += sizeTag(o, base);
    if (o.color) tg += `\\1c${C(o.color)}&`;
    if (wantBox) tg += `\\3c${C(o.box)}&\\4c${C(o.box)}&`;
    else if (o.box === 'none' && BOXED.has(st)) tg += `\\3a&HFF&\\4a&HFF&${o.outline ? '' : ''}`;
    if (o.outline && !(wantBox || BOXED.has(st))) tg += `\\3c${C(o.outline)}&`;
    if (o.opacity !== undefined && o.opacity < 1) tg += `\\alpha&H${Math.round((1 - o.opacity) * 255).toString(16).padStart(2, '0').toUpperCase()}&`;
    if (o.rotate) tg += `\\frz${-Math.round(o.rotate * 10) / 10}`;
    return [st, tg];
  };
  for (const o of g.overlays || []) {
    if (o.type === 'image') continue; // pictures / stickers are composited by FFmpeg, not libass
    const d = o.end - o.start, txt = esc(o.text);
    const kind = o.type === 'title' ? o.preset || 'movie-title' : o.type;
    switch (kind) {
      case 'lower-third': {
        const p = placement(o, { w, h }, 'bottom-left'); const [st, tg] = look(o, 'Lower', 54);
        const a = o.anim && o.anim !== 'auto' ? animTags(o.anim, o, p) : `\\fad(200,250)\\move(${Math.round(-w * 0.3)},${Math.round(p.y * h)},${Math.round(p.x * w)},${Math.round(p.y * h)},0,280)`;
        add(o.start, o.end, st, `{\\an${p.an}${/\\move/.test(a) ? '' : `\\pos(${Math.round(p.x * w)},${Math.round(p.y * h)})`}${tg}${a}}${txt}`, 2); break;
      }
      case 'imdb-credit': {
        const [main, ...rest] = String(o.text).split('|');
        const p = placement(o, { w, h }, 'center'); const [st, tg] = look(o, 'Title', 124); const [st2, tg2] = look({ ...o, size: o.size ? o.size * 0.42 : undefined }, 'Credit', 52);
        const k = (o.size || 0.06) / 0.06;
        add(o.start, o.end, st, `{\\fad(400,400)\\an5\\pos(${Math.round(p.x * w)},${Math.round(p.y * h - 40 * s * k)})${tg}\\fsp4\\t(0,${ms(d)},\\fsp14)}${esc(main.trim())}`, 2);
        if (rest.length) add(o.start + 0.3, o.end, st2, `{\\fad(400,400)\\an5\\pos(${Math.round(p.x * w)},${Math.round(p.y * h + 90 * s * k)})${tg2}}${esc(rest.join(' · ').trim())}`, 2);
        break;
      }
      case 'pro': {
        // DaVinci Fusion title motion (from the Plugin Titles pack), redrawn with libass tags:
        // anim.in = wipe|type|spread|flip|rotate|circle|slide-*|glitch|pop|fade, pro.bar = wipe|side|frame|circle
        const p = placement(o, { w, h }, 'center'), X = Math.round(p.x * w), Y = Math.round(p.y * h);
        const [st, tg] = look(o, 'Title', 124); const k = (o.size || 0.06) / 0.06, fs = 124 * s * k;
        const inMs = ms(Math.min(1.2, Math.max(0.25, o.pro?.inSec || 0.6))), outMs = ms(Math.min(1, o.pro?.outSec || 0.4));
        const hw = Math.round(Math.min(w * 0.46, (String(o.text).length * fs * 0.33) + 20)), hh = Math.round(fs * 0.62);
        const box = (x2) => `\\clip(${X - hw},${Y - hh},${x2},${Y + hh})`;
        const mv = (dx, dy) => `\\move(${X + dx},${Y + dy},${X},${Y},0,${inMs})`;
        const IN = {
          wipe: `${box(X - hw)}\\t(0,${inMs},${box(X + hw)})`, type: `${box(X - hw)}\\t(0,${inMs},${box(X + hw)})`,
          spread: `\\fsp${Math.round(30 * s)}\\t(0,${inMs},\\fsp0)\\fad(${Math.round(inMs / 2)},${outMs})`,
          flip: `\\fscy0\\t(0,${inMs},\\fscy100)`, rotate: `\\frz-90\\t(0,${inMs},\\frz0)\\fad(${Math.round(inMs / 2)},${outMs})`,
          circle: `\\fscx20\\fscy20\\t(0,${inMs},\\fscx100\\fscy100)\\fad(${Math.round(inMs / 2)},${outMs})`,
          'slide-left': mv(-Math.round(w * 0.3), 0), 'slide-right': mv(Math.round(w * 0.3), 0), 'slide-down': mv(0, -Math.round(h * 0.2)), 'slide-up': mv(0, Math.round(h * 0.2)),
          pop: `\\fscx70\\fscy70\\t(0,140,\\fscx104\\fscy104)\\t(140,220,\\fscx100\\fscy100)`, fade: `\\fad(${inMs},${outMs})`,
        };
        const ain = o.motion?.in || 'fade'; const a = IN[ain] ?? IN.fade; const moving = /\\move/.test(a);
        const pos = moving ? `\\an5` : `\\an5\\pos(${X},${Y})`; const fadeOut = /\\fad/.test(a) ? '' : `\\fad(0,${outMs})`;
        if (ain === 'glitch') {
          add(o.start, o.start + 0.35, st, `{\\an5\\pos(${X + 8},${Y})${tg}\\c&H00FFFF00&\\alpha&H60&}${txt}`, 1);
          add(o.start, o.start + 0.35, st, `{\\an5\\pos(${X - 8},${Y})${tg}\\c${C('red')}&\\alpha&H40&}${txt}`, 1);
        }
        add(o.start, o.end, st, `{${pos}${tg}${a}${fadeOut}}${txt}`, 3);
        // accent bar under / beside / around the title, revealed with the text
        const bar = o.pro?.bar, col = C(o.barColor || 'red'), th = Math.max(3, Math.round(6 * s * k));
        const shape = (x1, y1, x2, y2) => `m ${x1} ${y1} l ${x2} ${y1} ${x2} ${y2} ${x1} ${y2}`;
        if (bar === 'wipe') add(o.start, o.end, 'Title', `{\\an7\\pos(0,0)\\1c${col}&\\bord0\\shad0${box(X - hw)}\\t(0,${inMs},${box(X + hw)})\\fad(0,${outMs})\\p1}${shape(X - hw, Y + hh, X + hw, Y + hh + th)}{\\p0}`, 2);
        if (bar === 'side') add(o.start, o.end, 'Title', `{\\an7\\pos(0,0)\\1c${col}&\\bord0\\shad0\\fad(${inMs},${outMs})\\p1}${shape(X - hw - th * 4, Y - hh, X - hw - th, Y + hh)}{\\p0}`, 2);
        if (bar === 'frame' || bar === 'circle') add(o.start, o.end, 'Title', `{\\an7\\pos(0,0)\\1a&HFF&\\3c${col}&\\bord${th}\\shad0\\fad(${inMs},${outMs})\\p1}${shape(X - hw - th * 3, Y - hh - th * 2, X + hw + th * 3, Y + hh + th * 2)}{\\p0}`, 2);
        if (o.sub) { const [st2, tg2] = look({ ...o, size: o.size ? o.size * 0.36 : undefined, color: o.subColor || o.color }, 'Credit', 46); add(o.start + Math.min(0.5, (o.end - o.start) / 3), o.end, st2, `{\\an5\\pos(${X},${Y + hh + (bar === 'frame' || bar === 'circle' ? th * 3 : 0) + Math.round(44 * s * k)})${tg2}\\fad(250,${outMs})}${esc(o.sub)}`, 3); }
        break;
      }
      case 'glitch': {
        const p = placement(o, { w, h }, 'center'), X = Math.round(p.x * w), Y = Math.round(p.y * h); const [st, tg] = look(o, 'Heavy', 112);
        add(o.start, o.end, st, `{\\an${p.an}\\pos(${X + 6},${Y})${tg}\\c&H00FFFF00&\\alpha&H60&\\fad(0,120)}${txt}`, 1);
        add(o.start, o.end, st, `{\\an${p.an}\\pos(${X - 6},${Y})${tg}\\c${C('red')}&\\alpha&H40&\\fad(0,120)}${txt}`, 1);
        add(o.start, o.end, st, `{\\an${p.an}\\pos(${X},${Y})${tg}\\fad(0,120)}${txt}`, 2); break;
      }
      default: {
        const K = KIND[kind] || KIND['movie-title'];
        const p = placement(o, { w, h }, K.anchor); const [st, tg] = look(o, o.style === 'clean' ? 'Clean' : K.style, K.base);
        const a = animTags(!o.anim || o.anim === 'auto' ? K.anim : o.anim, o, p);
        add(o.start, o.end, st, `{${/\\move/.test(a) ? `\\an${p.an}` : at(p)}${tg}${a}${kind === 'movie-title' ? '\\blur1' : ''}}${txt}`, K.layer);
      }
    }
  }
  // Brand end card: site line on the last seconds (on by default, "no end card" in the prompt turns it off)
  const endCard = { ...(B.endCard || {}), ...(g.brand?.endCard || {}) };
  const ctaAtEnd = (g.overlays || []).some((o) => o.type === 'cta' && o.end > total - endCard.duration);
  if (endCard.enabled && !ctaAtEnd && total > endCard.duration + 1) {
    add(total - endCard.duration, total, 'Cta', `{\\an5\\pos(${cx},${Math.round(h * (h > w * 1.2 ? 0.62 : 0.72))})\\fad(200,0)\\fscx80\\fscy80\\t(0,220,\\fscx100\\fscy100)}${esc(endCard.text || B.siteLine)}`, 4);
  }
  void cy;
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n${styles.join('\n')}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join('\n')}\n`;
}

/** Words on the timeline: music-relative lyric words shifted by the music offset, clipped to the edit. */
export function timelineWords(g) {
  const off = g.music?.offset || 0, end = g.clips.reduce((m, c) => Math.max(m, c.start + clipDur(c)), 0);
  return (g.words || []).map((w) => ({ ...w, start: w.start - off, end: w.end - off })).filter((w) => w.end > 0 && w.start < end);
}

export function toSrt(words) {
  return groupLines(words, 40).map((l, i) => {
    const f = (s) => { const ms = Math.round(Math.max(0, s) * 1000); const h = Math.floor(ms / 3.6e6), m = Math.floor(ms / 6e4) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    return `${i + 1}\n${f(l.start)} --> ${f(l.end)}\n${l.text}\n`;
  }).join('\n');
}
