// Filter bank (v7): 96 looks built from one colourist recipe each, in the order a grade is done:
// lift / gamma / gain per channel -> contrast -> saturation -> split toning (shadows, highlights)
// -> fade (matte blacks) -> optional B&W or cross-process -> hue rotation. Generated into the same
// 33^3 LUT texture as the hand-written looks, so preview and export stay identical. No files.

const C = (x) => Math.min(1, Math.max(0, x));
const L = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function hueRot([r, g, b], a) {
  if (!a) return [r, g, b];
  const c = Math.cos(a), s = Math.sin(a), k = 1 / 3, q = Math.sqrt(k);
  const m = (x, y, z) => [x * (c + (1 - c) * k) + y * (k * (1 - c) - q * s) + z * (k * (1 - c) + q * s), x * (k * (1 - c) + q * s) + y * (c + k * (1 - c)) + z * (k * (1 - c) - q * s), x * (k * (1 - c) - q * s) + y * (k * (1 - c) + q * s) + z * (c + k * (1 - c))];
  return m(r, g, b);
}
/** Build a look function from a recipe. */
export function recipe(o) {
  const lift = o.lift || [0, 0, 0], gain = o.gain || [1, 1, 1], gam = o.gamma || [1, 1, 1];
  const con = o.con ?? 1, sat = o.sat ?? 1, fade = o.fade || 0, sh = o.sh || [0, 0, 0], hi = o.hi || [0, 0, 0];
  return (r, g, b) => {
    let v = [r, g, b].map((x, i) => C(Math.pow(C(x * gain[i] + lift[i] * (1 - x)), 1 / gam[i])));
    v = v.map((x) => C((x - 0.5) * con + 0.5 + (o.bright || 0)));
    let l = L(...v);
    v = v.map((x) => C(l + (x - l) * sat));
    l = L(...v); const ws = (1 - l) ** 2, wh = l ** 2;
    v = v.map((x, i) => C(x + sh[i] * ws + hi[i] * wh));
    if (o.bw) { const m = C((L(...v) - 0.5) * (o.bwCon || 1.15) + 0.5); v = [m + (o.tone?.[0] || 0) * (1 - m), m + (o.tone?.[1] || 0) * (1 - m), m + (o.tone?.[2] || 0) * (1 - m)]; }
    if (o.cross) v = [C(v[0] * 1.1 + 0.05 * (v[0] - 0.5)), C(Math.pow(v[1], 0.9)), C(v[2] * 0.75 + 0.15)];
    if (o.hue) v = hueRot(v, o.hue);
    if (fade) v = v.map((x) => fade + x * (1 - fade * 1.15));
    return v.map(C);
  };
}

// [id, name, category, recipe]
const B = [
  // Film
  ['film-portrait', 'Warm Portrait Film', 'Film', { lift: [0.03, 0.02, 0.01], gain: [1.04, 1, 0.94], con: 1.05, sat: 0.9, fade: 0.03, sh: [0.02, 0, -0.01] }],
  ['film-chrome', 'Slide Chrome', 'Film', { con: 1.25, sat: 1.3, gain: [1.02, 1, 1.03], sh: [0, 0, 0.03] }],
  ['film-tungsten', 'Tungsten 800 Night', 'Film', { lift: [0, 0.02, 0.05], gain: [0.95, 0.98, 1.08], con: 1.1, sat: 1.05, hi: [0.06, 0.02, -0.02], sh: [-0.02, 0.01, 0.05] }],
  ['film-green', 'Green Film Stock', 'Film', { gain: [0.97, 1.03, 0.98], con: 1.08, sat: 0.95, sh: [-0.01, 0.03, 0.01], fade: 0.04 }],
  ['film-expired', 'Expired Film', 'Film', { lift: [0.06, 0.04, 0.08], gain: [1.05, 0.97, 0.88], con: 0.9, sat: 0.8, fade: 0.06, hue: 0.06 }],
  ['film-cross', 'Cross Process', 'Film', { con: 1.15, sat: 1.1, cross: true }],
  ['film-instant', 'Instant Photo', 'Film', { lift: [0.07, 0.06, 0.05], gain: [1.02, 0.98, 0.9], con: 0.92, sat: 0.85, fade: 0.08, hi: [0.03, 0.02, -0.03] }],
  ['film-ektar', 'Punchy Landscape Film', 'Film', { con: 1.18, sat: 1.35, gain: [1.04, 1, 0.97] }],
  ['film-400h', 'Pastel Wedding Film', 'Film', { lift: [0.04, 0.05, 0.05], con: 0.92, sat: 0.85, gain: [1, 1.02, 1.02], fade: 0.05, hi: [0, 0.02, 0.02] }],
  ['film-cine', 'Motion Picture Print', 'Film', { con: 1.2, sat: 0.92, sh: [-0.02, 0.01, 0.04], hi: [0.05, 0.02, -0.03], gamma: [1, 0.98, 0.96] }],
  // Cinematic
  ['cine-blockbuster', 'Blockbuster Teal/Orange', 'Cinematic', { con: 1.2, sat: 1.1, sh: [-0.05, 0.03, 0.08], hi: [0.08, 0.03, -0.06] }],
  ['cine-thriller', 'Thriller Green', 'Cinematic', { con: 1.15, sat: 0.75, gain: [0.95, 1.03, 0.93], sh: [-0.02, 0.03, 0], fade: 0.02 }],
  ['cine-desert', 'Desert Epic', 'Cinematic', { con: 1.12, sat: 0.95, gain: [1.08, 1, 0.82], hi: [0.05, 0.02, -0.04] }],
  ['cine-arctic', 'Arctic Steel', 'Cinematic', { con: 1.1, sat: 0.6, gain: [0.92, 0.98, 1.08], sh: [0, 0.02, 0.06] }],
  ['cine-noir', 'Neo Noir', 'Cinematic', { con: 1.35, sat: 0.55, sh: [0, 0.02, 0.06], hi: [0.04, 0.03, 0] }],
  ['cine-war', 'War Film Bleach', 'Cinematic', { con: 1.35, sat: 0.45, gain: [1.02, 1, 0.95], fade: 0.02 }],
  ['cine-scifi', 'Sci-Fi Cyan', 'Cinematic', { con: 1.15, sat: 0.9, gain: [0.9, 1.02, 1.06], sh: [-0.02, 0.04, 0.06] }],
  ['cine-romance', 'Romance Glow', 'Cinematic', { lift: [0.03, 0.02, 0.02], con: 0.95, sat: 1.05, gain: [1.05, 1, 0.96], hi: [0.05, 0.02, 0.01] }],
  ['cine-horror', 'Horror Sick', 'Cinematic', { con: 1.25, sat: 0.6, gain: [0.95, 1.04, 0.9], sh: [0.02, 0.04, -0.02], fade: 0.03 }],
  ['cine-western', 'Western Dust', 'Cinematic', { con: 1.1, sat: 0.7, gain: [1.1, 1.0, 0.78], fade: 0.04 }],
  ['cine-gotham', 'Dark City', 'Cinematic', { con: 1.3, sat: 0.7, gamma: [0.95, 0.95, 1], sh: [0, 0.02, 0.05], gain: [0.98, 0.97, 1] }],
  ['cine-heist', 'Heist Gold', 'Cinematic', { con: 1.18, sat: 0.95, gain: [1.08, 1.02, 0.85], sh: [-0.01, 0.01, 0.03] }],
  // Music video
  ['mv-metal', 'Metal Steel', 'Music video', { con: 1.35, sat: 0.55, sh: [0, 0.01, 0.04], gain: [1, 0.98, 1] }],
  ['mv-hellfire', 'Hellfire Red', 'Music video', { con: 1.3, sat: 1.1, gain: [1.15, 0.9, 0.85], sh: [0.06, -0.01, -0.01] }],
  ['mv-hiphop', 'Street Gold', 'Music video', { con: 1.2, sat: 1.15, gain: [1.06, 1.01, 0.9], hi: [0.05, 0.03, -0.02] }],
  ['mv-trap', 'Trap Purple', 'Music video', { con: 1.2, sat: 1.15, sh: [0.06, -0.02, 0.1], hi: [0.02, -0.01, 0.04] }],
  ['mv-pop', 'Pop Candy', 'Music video', { con: 1.05, sat: 1.4, lift: [0.03, 0.02, 0.04], hi: [0.03, 0, 0.04] }],
  ['mv-indie', 'Indie Haze', 'Music video', { lift: [0.05, 0.05, 0.04], con: 0.9, sat: 0.8, fade: 0.07, gain: [1.03, 1, 0.95] }],
  ['mv-worship', 'Worship Light', 'Music video', { lift: [0.04, 0.03, 0.02], con: 0.95, sat: 0.95, gain: [1.06, 1.03, 0.98], hi: [0.06, 0.05, 0.02] }],
  ['mv-drill', 'Drill Cold', 'Music video', { con: 1.25, sat: 0.6, gain: [0.93, 0.98, 1.08], sh: [-0.02, 0, 0.05] }],
  ['mv-rave', 'Rave Magenta', 'Music video', { con: 1.2, sat: 1.4, sh: [0.08, -0.03, 0.08], hi: [-0.02, 0.04, 0.06] }],
  ['mv-grunge', 'Grunge Dirt', 'Music video', { con: 1.2, sat: 0.65, gain: [1.02, 1, 0.88], fade: 0.05, sh: [0.02, 0.02, -0.01] }],
  ['mv-stage', 'Stage Lights', 'Music video', { con: 1.25, sat: 1.25, sh: [0.02, -0.02, 0.08], hi: [0.06, 0.02, -0.02] }],
  ['mv-acoustic', 'Acoustic Warm', 'Music video', { lift: [0.03, 0.02, 0.01], con: 0.98, sat: 0.9, gain: [1.06, 1.01, 0.92] }],
  // Moody
  ['moody-forest', 'Moody Forest', 'Moody', { con: 1.1, sat: 0.7, gain: [0.95, 1.02, 0.95], sh: [0, 0.03, 0.02], fade: 0.04 }],
  ['moody-rain', 'Rainy Day', 'Moody', { con: 1.05, sat: 0.6, gain: [0.94, 0.98, 1.04], fade: 0.05 }],
  ['moody-brown', 'Moody Brown', 'Moody', { con: 1.1, sat: 0.7, gain: [1.04, 0.98, 0.88], fade: 0.04 }],
  ['moody-blue', 'Blue Hour', 'Moody', { con: 1.08, sat: 0.85, gain: [0.9, 0.97, 1.1], sh: [0, 0.01, 0.05] }],
  ['moody-ash', 'Ash Grey', 'Moody', { con: 1.05, sat: 0.4, fade: 0.06 }],
  ['moody-deep', 'Deep Shadows', 'Moody', { con: 1.3, sat: 0.85, gamma: [0.9, 0.9, 0.92] }],
  ['moody-teal', 'Moody Teal', 'Moody', { con: 1.12, sat: 0.75, sh: [-0.03, 0.03, 0.05], gain: [0.96, 1, 1] }],
  ['moody-wine', 'Wine', 'Moody', { con: 1.15, sat: 0.8, sh: [0.05, -0.01, 0.03], gain: [1.04, 0.95, 0.95] }],
  // Vintage
  ['vin-70s', '70s Warm', 'Vintage', { lift: [0.06, 0.04, 0.02], gain: [1.06, 1, 0.82], con: 0.95, sat: 0.85, fade: 0.05 }],
  ['vin-80s', '80s Video', 'Vintage', { con: 1.05, sat: 1.2, lift: [0.03, 0.02, 0.05], hi: [0.04, 0, 0.05] }],
  ['vin-90s', '90s Camcorder', 'Vintage', { con: 1.08, sat: 0.9, gain: [1.02, 1.03, 0.95], fade: 0.03, sh: [0, 0.02, 0] }],
  ['vin-sepia-soft', 'Soft Sepia', 'Vintage', { bw: true, tone: [0.12, 0.06, -0.02], bwCon: 1.05, fade: 0.04 }],
  ['vin-postcard', 'Postcard', 'Vintage', { lift: [0.05, 0.04, 0.02], con: 0.9, sat: 1.1, gain: [1.04, 1.0, 0.9], fade: 0.05 }],
  ['vin-faded-blue', 'Faded Blue', 'Vintage', { lift: [0.03, 0.05, 0.08], con: 0.9, sat: 0.7, fade: 0.08 }],
  ['vin-kodachrome', 'Classic Slide', 'Vintage', { con: 1.2, sat: 1.15, gain: [1.05, 1, 0.92], sh: [0.01, 0, 0.03] }],
  ['vin-lomo', 'Lomo', 'Vintage', { con: 1.3, sat: 1.25, cross: true, gamma: [1, 1, 0.95] }],
  // Black & white
  ['bw-classic', 'Classic B&W', 'B&W', { bw: true, bwCon: 1.15 }],
  ['bw-hard', 'Hard B&W', 'B&W', { bw: true, bwCon: 1.55 }],
  ['bw-soft', 'Soft B&W', 'B&W', { bw: true, bwCon: 0.9, fade: 0.05 }],
  ['bw-silver', 'Silver Print', 'B&W', { bw: true, bwCon: 1.25, tone: [-0.01, 0, 0.03] }],
  ['bw-selenium', 'Selenium', 'B&W', { bw: true, bwCon: 1.2, tone: [0.05, 0, 0.04] }],
  ['bw-cyanotype', 'Cyanotype', 'B&W', { bw: true, bwCon: 1.1, tone: [-0.15, 0.02, 0.2] }],
  ['bw-red-filter', 'Red Filter Sky', 'B&W', { gain: [1.3, 0.85, 0.6], bw: true, bwCon: 1.3 }],
  ['bw-noir', 'Film Noir', 'B&W', { bw: true, bwCon: 1.7, gamma: [0.9, 0.9, 0.9] }],
  // Neon / cyber
  ['neon-tokyo', 'Neon Tokyo', 'Neon', { con: 1.2, sat: 1.4, sh: [0.06, -0.02, 0.1], hi: [-0.04, 0.05, 0.06] }],
  ['neon-vapor', 'Vaporwave', 'Neon', { con: 1.05, sat: 1.3, lift: [0.06, 0.02, 0.08], hue: -0.15, fade: 0.04 }],
  ['neon-synth', 'Synthwave', 'Neon', { con: 1.2, sat: 1.35, sh: [0.1, -0.03, 0.12], hi: [0.08, 0.02, -0.04] }],
  ['neon-acid', 'Acid Green', 'Neon', { con: 1.2, sat: 1.3, gain: [0.9, 1.12, 0.85], hue: 0.1 }],
  ['neon-ice', 'Ice Neon', 'Neon', { con: 1.2, sat: 1.25, gain: [0.85, 1.02, 1.15], sh: [0, 0.03, 0.08] }],
  ['neon-matrix', 'Code Rain', 'Neon', { con: 1.25, sat: 0.9, gain: [0.75, 1.1, 0.7], sh: [-0.02, 0.05, -0.02] }],
  ['neon-ultra', 'Ultra Violet', 'Neon', { con: 1.15, sat: 1.2, gain: [1.0, 0.85, 1.15], sh: [0.05, -0.02, 0.1] }],
  ['neon-blade', 'Replicant Orange', 'Neon', { con: 1.2, sat: 1.1, gain: [1.15, 0.95, 0.75], sh: [0.02, 0.01, 0.05], fade: 0.03 }],
  // Warm / cold / nature / skin
  ['warm-honey', 'Honey', 'Warm', { gain: [1.08, 1.02, 0.86], con: 1.05, sat: 1.05 }],
  ['warm-peach', 'Peach', 'Warm', { lift: [0.04, 0.02, 0.02], gain: [1.06, 1.0, 0.95], sat: 0.95, fade: 0.03 }],
  ['warm-sunkissed', 'Sun-kissed', 'Warm', { gain: [1.1, 1.03, 0.88], hi: [0.05, 0.03, -0.02], con: 1.05 }],
  ['warm-amber', 'Amber Night', 'Warm', { gain: [1.12, 0.98, 0.78], con: 1.15, sat: 1.05, sh: [0.03, 0.01, -0.01] }],
  ['cold-frost', 'Frost', 'Cold', { gain: [0.9, 0.98, 1.1], sat: 0.8, lift: [0, 0.02, 0.04] }],
  ['cold-steel', 'Cold Steel', 'Cold', { gain: [0.92, 0.98, 1.06], sat: 0.6, con: 1.15 }],
  ['cold-ocean', 'Ocean', 'Cold', { gain: [0.88, 1.02, 1.1], sat: 1.1, sh: [-0.02, 0.02, 0.05] }],
  ['cold-winter', 'Winter Morning', 'Cold', { lift: [0.03, 0.04, 0.06], gain: [0.95, 1.0, 1.06], con: 0.95, sat: 0.8, fade: 0.03 }],
  ['nat-lush', 'Lush Green', 'Nature', { gain: [0.96, 1.06, 0.95], sat: 1.2, con: 1.05 }],
  ['nat-autumn', 'Autumn', 'Nature', { gain: [1.08, 1.0, 0.85], sat: 1.15, hue: 0.04, con: 1.05 }],
  ['nat-sky', 'Blue Sky Boost', 'Nature', { sat: 1.15, gain: [0.98, 1, 1.06], con: 1.05 }],
  ['nat-golden', 'Golden Field', 'Nature', { gain: [1.1, 1.05, 0.82], sat: 1.1, hi: [0.04, 0.03, -0.02] }],
  ['skin-true', 'True Skin', 'Skin', { gain: [1.03, 1.0, 0.97], sat: 0.95, con: 1.02 }],
  ['skin-glow', 'Skin Glow', 'Skin', { lift: [0.03, 0.02, 0.02], gain: [1.05, 1.01, 0.97], sat: 0.95, hi: [0.04, 0.02, 0.01] }],
  ['skin-bronze', 'Bronze', 'Skin', { gain: [1.08, 1.0, 0.88], sat: 1.05, con: 1.1 }],
  ['skin-porcelain', 'Porcelain', 'Skin', { lift: [0.04, 0.04, 0.05], sat: 0.8, con: 0.95, gain: [1.0, 1.0, 1.02] }],
  // Matte / dramatic / night
  ['matte-soft', 'Soft Matte', 'Matte', { fade: 0.08, sat: 0.9, con: 0.95 }],
  ['matte-insta', 'Feed Matte', 'Matte', { fade: 0.06, sat: 1.05, con: 1.05, gain: [1.03, 1.0, 0.97] }],
  ['matte-green', 'Matte Green', 'Matte', { fade: 0.07, sat: 0.85, sh: [-0.01, 0.03, 0.01] }],
  ['matte-pink', 'Matte Pink', 'Matte', { fade: 0.07, sat: 0.9, sh: [0.04, 0, 0.03], hi: [0.02, 0, 0.01] }],
  ['drama-hdr', 'HDR Drama', 'Dramatic', { con: 1.35, sat: 1.25, gamma: [1.05, 1.05, 1.05] }],
  ['drama-storm', 'Storm', 'Dramatic', { con: 1.3, sat: 0.6, gain: [0.95, 0.98, 1.04], gamma: [0.95, 0.95, 0.95] }],
  ['drama-fire', 'Fire & Ash', 'Dramatic', { con: 1.3, sat: 0.9, gain: [1.15, 0.95, 0.8], sh: [0, 0, 0.02] }],
  ['drama-gold-black', 'Gold & Black', 'Dramatic', { con: 1.45, sat: 0.9, gain: [1.1, 1.0, 0.7], gamma: [0.9, 0.9, 0.9] }],
  ['night-city', 'City Night', 'Night', { con: 1.2, sat: 1.15, sh: [-0.01, 0.01, 0.06], hi: [0.06, 0.03, -0.03] }],
  ['night-moon', 'Moonlight', 'Night', { con: 1.1, sat: 0.55, gain: [0.85, 0.95, 1.12], gamma: [0.92, 0.92, 0.95] }],
  ['night-vision', 'Night Vision', 'Night', { bw: true, bwCon: 1.3, tone: [-0.2, 0.25, -0.2] }],
  ['night-sodium', 'Sodium Street', 'Night', { gain: [1.15, 0.98, 0.7], con: 1.2, sat: 0.9 }],
];

export const BANK_LOOKS = B.map(([id, name, cat, r]) => ({ id, name, cat, f: recipe(r) }));
export const LOOK_CATS = ['BD316', 'Film', 'Cinematic', 'Music video', 'Moody', 'Vintage', 'B&W', 'Neon', 'Warm', 'Cold', 'Nature', 'Skin', 'Matte', 'Dramatic', 'Night', 'Classic'];

/** Colour-correction presets for the Adjust panel: ordinary slider values, so every one stays editable. */
export const ADJ_PRESETS = [
  ['Fix dark footage', { exposure: 0.6, shadows: 0.4, contrast: 0.05, satur: 0.05 }],
  ['Fix bright / washed out', { exposure: -0.4, highlights: -0.5, contrast: 0.15, satur: 0.1 }],
  ['Fix blue (too cold)', { temp: 0.35, tint: 0.05 }],
  ['Fix orange (too warm)', { temp: -0.35 }],
  ['Fix green cast', { tint: 0.3 }],
  ['Fix magenta cast', { tint: -0.3 }],
  ['Phone footage to cinema', { contrast: 0.15, satur: -0.1, highlights: -0.3, shadows: -0.1, vignette: 0.25, grain: 0.15, sharpen: 0.1 }],
  ['Flat / log footage', { contrast: 0.45, satur: 0.35, shadows: -0.15, highlights: -0.1 }],
  ['Stage lights (crushed reds)', { satur: -0.2, highlights: -0.35, temp: -0.1, contrast: 0.1 }],
  ['Night club', { exposure: 0.3, shadows: 0.3, contrast: 0.2, satur: 0.2, grain: 0.1 }],
  ['Skin friendly', { temp: 0.08, satur: -0.08, highlights: -0.15, sharpen: 0 }],
  ['Crisp detail', { sharpen: 0.45, contrast: 0.1 }],
  ['Soft dream', { contrast: -0.15, highlights: 0.2, fade: 0.2, satur: -0.1 }],
  ['Punchy social', { contrast: 0.25, satur: 0.3, sharpen: 0.25, vignette: 0.15 }],
  ['Moody shadows', { exposure: -0.2, shadows: -0.3, contrast: 0.2, satur: -0.25, vignette: 0.35 }],
  ['Matte film', { fade: 0.35, contrast: -0.05, grain: 0.25 }],
  ['Sunset boost', { temp: 0.3, satur: 0.2, highlights: -0.1 }],
  ['Clean white balance', { temp: 0, tint: 0, contrast: 0.05 }],
  ['Heavy grain 16 mm', { grain: 0.6, fade: 0.15, vignette: 0.3, satur: -0.15 }],
  ['Spotlight on subject', { vignette: 0.7, exposure: 0.15, contrast: 0.1 }],
];
