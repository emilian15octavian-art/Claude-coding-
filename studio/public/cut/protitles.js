// Pro Titles: one preset per distinct motion found in Dip's DaVinci "Plugin Titles" pack
// (Ultimate Title Templates Pack.drfx, 47 Fusion titles, analysed with fusion.js on 17 Dec 2026).
// Only the motion is kept (direction, bars, timing); text and colours are BD316 brand defaults and
// stay editable. Import the pack itself on the phone (Text > Pro Titles > Import) to get all 47.
import { recipeToTitle } from './fusion.js';

// [label, analysed motion, inSec, from-title numbers in the pack]
const M = (label, motion, inSec, from, sub = 'BLEEDING DEBTS 316') => ({ label, motion: { move: null, ...motion }, inSec, outSec: 0.4, from, sub });
const PRESETS = [
  M('Bar wipe', { move: { dx: 0.17, dy: 0 }, bar: true, scale: true, fade: true }, 1, [2, 17]),
  M('Type + bar', { move: { dx: 0.55, dy: 0 }, bar: true, typeOn: true }, 1.4, [3, 5, 9, 10, 24]),
  M('Type + side bar', { move: { dx: 0, dy: 0.3 }, bar: true, typeOn: true }, 1.3, [8, 22, 23]),
  M('Letter spread', { spread: true, scale: true, fade: true }, 1.3, [11, 14]),
  M('Spread in frame', { spread: true, bar: true, border: true }, 1.3, [6, 12]),
  M('Spread + ring', { spread: true, ellipse: true, border: true }, 1.3, [7]),
  M('3D flip + frame', { flip3d: true, bar: true, border: true, rotate: true }, 0.8, [1]),
  M('3D flip + bar', { flip3d: true, bar: true, move: { dx: 0.2, dy: 0 } }, 1, [40, 46, 51]),
  M('Rotate in', { rotate: true, fade: true }, 1.1, [13]),
  M('Drop down', { move: { dx: 0, dy: -1.9 }, scale: true }, 1.6, [15, 37, 52]),
  M('Rise up', { move: { dx: 0, dy: 0.5 } }, 1.3, [30]),
  M('Slide from left', { move: { dx: 0.9, dy: 0 }, fade: true }, 1.2, [28, 34, 39, 42, 47]),
  M('Slide from right', { move: { dx: -1, dy: 0 }, scale: true }, 1.4, [33, 35, 38]),
  M('Slide + frame', { move: { dx: -0.41, dy: 0 }, scale: true, border: true }, 1, [27]),
  M('Wipe + frame', { move: { dx: 0.44, dy: 0 }, bar: true, border: true }, 1.6, [19, 21]),
  M('Pop in frame', { scale: true, fade: true, border: true }, 1, [26]),
  M('Glitch', { glitch: true, scale: true, move: { dx: 0.4, dy: 0 } }, 1.5, [45, 48, 49]),
  M('Glitch ring blink', { glitch: true, ellipse: true, bar: true, blink: true }, 1.6, [18, 43]),
  M('Glow ring + grain', { ellipse: true, glow: true, grain: true, scale: true }, 1.6, [29]),
  M('Clean fade', { fade: true }, 0.9, [25, 31]),
];

/** Presets as text items (ready to push into a project). */
export const PRO_TITLES = PRESETS.map((p, i) => {
  const t = recipeToTitle({ name: p.label, fonts: [], lines: ['YOUR TITLE', p.sub], inSec: p.inSec, outSec: p.outSec, motion: p.motion });
  return { id: `pro-${i + 1}`, name: p.label, from: p.from, ...t };
});

/** A Pro title item for a project at time t. */
export function proTitleItem(preset, { start, end, x = 0.5, y = 0.42, text, sub, uid }) {
  return { id: uid('t'), style: 'pro', text: text ?? preset.text, sub: sub ?? preset.sub, start, end, x, y, scale: 1, rot: 0, anim: { ...preset.anim }, pro: { ...preset.pro }, custom: { ...(preset.custom || {}) } };
}
