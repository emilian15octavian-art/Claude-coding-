// Cartoon reel "There are two of us": RUSH gets louder, the neighbour moves, and finds out who lives next door.
// draw(t) returns the whole picture at second t (1080 × 1920), so every run gives the same film. Our own characters only.
export const total = 14.6;
export const caption = `RUSH's New Year's resolution: louder\nSatire, but the band is real: two guys from Romania making groove metal after work.\nThe scream is from our song cornucopium.\nWhich one are you: the loud one or the one who moved?\n\n#newyearsresolution #neighbours #metalmemes #groovemetal #bleedingdebts316`;
// sound: v = music video, ss = from second; fx = the site's own sound bank
export const sound = [
  { v: 'k', ss: 8, at: 0, dur: 3.3, gain: 0.3, low: 420 }, { fx: 'click-1', at: 2.35, gain: 0.8 }, { fx: 'click-1', at: 2.6, gain: 0.8 }, { fx: 'click-1', at: 2.82, gain: 0.9 }, { fx: 'click-1', at: 3.02, gain: 1 },
  { fx: 'impact-1', at: 3.35, gain: 0.7 }, { v: 'k', ss: 57, at: 3.35, dur: 2.5, gain: 1 }, { v: 'k', ss: 59.5, at: 5.85, dur: 2.15, gain: 0.3, low: 380 }, { fx: 'click-1', at: 6.75, gain: 0.8 }, { fx: 'boom-1', at: 6.3, gain: 0.4 },
  { fx: 'impact-1', at: 10.35, gain: 0.6 }, { v: 'c', ss: 41.2, at: 10.35, dur: 2.75, gain: 1 }, { fx: 'click-1', at: 13.2, gain: 0.7 },
];
const K = '#0b0a0a', CREAM = '#f4f0ea', RED = '#e5383b', GOLD = '#ffd166', SKIN = '#e9b792';
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), out = (x) => 1 - (1 - cl(x)) ** 3, mix = (a, b, k) => a + (b - a) * k;
const spring = (x) => (x <= 0 ? 0 : 1 - Math.exp(-7 * x) * Math.cos(16 * x)), io = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const g = (x, y, s, r, inner) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(2)}) scale(${s.toFixed(3)})">${inner}</g>`;
const p = (d, fill = 'none', w = 9, stroke = K) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const limb = (d, col, w = 40) => p(d, 'none', w + 16) + p(d, 'none', w, col);
const dot = (x, y, r, f, w = 8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${K}" stroke-width="${w}"/>`;

// The neighbour. Origin: between his feet. mood: sleep | shock | tired | calm | stare
const neighbour = ({ mood = 'calm', armL = 'M-78 -250Q-130 -190 -112 -120', armR = 'M78 -250Q130 -190 112 -120', hair = 0, blink = false, legs = true }) => {
  const hand = (d) => { const m = d.match(/(-?[\d.]+) (-?[\d.]+)$/); return dot(+m[1], +m[2], 27, SKIN); };
  const eye = (x) => (mood === 'sleep' || blink ? p(`M${x - 24} -396q24 20 48 0`, 'none', 9) : mood === 'shock' ? dot(x, -400, 36, '#fff') + `<circle cx="${x}" cy="-400" r="8"/>` : mood === 'stare' ? dot(x, -400, 32, '#fff') + `<circle cx="${x}" cy="-400" r="12"/>` + p(`M${x - 34} -414h68`, SKIN, 9)
    : mood === 'tired' ? dot(x, -400, 30, '#fff') + `<circle cx="${x}" cy="-392" r="11"/>` + p(`M${x - 32} -406h64`, SKIN, 9) + p(`M${x - 20} -358q20 12 40 0`, 'none', 6) : dot(x, -400, 28, '#fff') + `<circle cx="${x}" cy="-398" r="11"/>`);
  const mouth = mood === 'shock' ? `<ellipse cx="0" cy="-292" rx="26" ry="34" fill="${K}"/>` : mood === 'calm' ? p('M-26 -300q26 26 52 0', 'none', 9) : mood === 'sleep' ? `<ellipse cx="0" cy="-296" rx="15" ry="13" fill="${K}"/>` : p('M-24 -294h48', 'none', 9);
  const blow = hair * 60;
  return `${legs ? p('M-60 -110L-64 -8H-14L-8 -100ZM60 -110L64 -8H14L8 -100Z', '#8fb0c9') + p('M-96 -4q4 -34 44 -30h40v30ZM96 -4q-4 -34 -44 -30h-40v30Z', RED) : ''}
    ${p('M-92 -86L-84 -236Q-74 -282 0 -282Q74 -282 84 -236L92 -86Q0 -62 -92 -86Z', '#b9d3e6')}${[-52, -18, 18, 52].map((x) => `<path d="M${x} -270V-82" stroke="#6f95b3" stroke-width="9"/>`).join('')}
    ${limb(armL, '#b9d3e6')}${hand(armL)}${limb(armR, '#b9d3e6')}${hand(armR)}
    ${p(`M-96 -420q${-50 - blow} ${-20 - blow} ${-30 - blow} 40q-20 40 30 50ZM96 -420q${50 + blow} ${-20 - blow} ${30 + blow} 40q20 40 -30 50Z`, '#b8b1a8')}
    ${p('M-112 -400Q-116 -520 0 -522Q116 -520 112 -400Q112 -262 0 -258Q-112 -262 -112 -400Z', SKIN)}${eye(-44)}${eye(44)}
    ${p(mood === 'shock' ? 'M-74 -462l44 -14M74 -462l-44 -14' : mood === 'tired' || mood === 'stare' ? 'M-74 -452h50M74 -452h-50' : 'M-70 -448q22 -14 44 -4M70 -448q-22 -14 -44 -4', 'none', 11, '#6e675f')}
    ${mouth}${p('M-62 -322Q-34 -366 0 -334Q34 -366 62 -322Q30 -306 0 -322Q-30 -306 -62 -322Z', '#8d857b')}${p('M-24 -352Q-30 -388 0 -390Q30 -388 24 -352Q0 -334 -24 -352Z', '#dd9f7a')}`;
};
// RUSH: the cat face from the comic on a black hoodie. Origin: feet
const rush = (cat, mood, arm, nod = 0) => `${p('M-70 -120L-74 -8H-14L-8 -110ZM70 -120L74 -8H14L8 -110Z', '#3a3440')}${p('M-104 -4q4 -36 48 -32h44v32ZM104 -4q-4 -36 -48 -32h-44v32Z', CREAM)}
  ${p('M-112 -92L-100 -250Q-84 -306 0 -306Q84 -306 100 -250L112 -92Q0 -66 -112 -92Z', '#26222a')}${p('M-26 -290V-214M26 -290V-214', 'none', 9, RED)}${p('M-52 -150Q0 -128 52 -150L60 -98Q0 -84 -60 -98Z', '#1b181f', 7)}
  ${limb('M-90 -250Q-146 -190 -120 -112', '#26222a', 44)}${dot(-120, -112, 28, '#fff')}${g(-150, -590 + nod, 0.75, nod * 0.25, cat[mood])}${limb(arm, '#26222a', 44)}${(() => { const m = arm.match(/(-?[\d.]+) (-?[\d.]+)$/); return dot(+m[1], +m[2], 28, '#fff'); })()}`;
const amp = (n, thump = 0) => `${p('M-130 0V-300Q-130 -320 -110 -320H110Q130 -320 130 -300V0Z', '#1b181f', 11)}<rect x="-108" y="-298" width="216" height="62" rx="8" fill="${GOLD}" stroke="${K}" stroke-width="7"/>${g(-62, -267, 1, -130 + n * 24, `<circle r="23" fill="${K}"/><path d="M0 -4V-19" stroke="${CREAM}" stroke-width="6" stroke-linecap="round"/>`)}<text x="44" y="-249" font-family="D" font-weight="900" font-size="52" text-anchor="middle" fill="${K}">${Math.round(n)}</text>
  ${dot(0, -118, 92, '#39343d', 9)}${dot(0, -118, 62 + thump * 14, '#57505c', 7)}${dot(0, -118, 24 + thump * 8, K, 0)}`;
// Mr. D.I.P.: backwards cap, long hair, shades, beard, white vest and the old microphone. m = how far the mouth is open
const dip = (m, lean) => g(0, 0, 1, lean, `${p('M-66 -120L-72 -8H-12L-8 -110ZM66 -120L72 -8H12L8 -110Z', '#2b3240')}${p('M-104 -4q4 -36 48 -32h44v32ZM104 -4q-4 -36 -48 -32h-44v32Z', '#6b4a33')}
  ${p('M-118 -470Q-168 -340 -136 -214Q-110 -190 -78 -214V-420ZM118 -470Q168 -340 136 -214Q110 -190 78 -214V-420Z', '#231a16')}${p('M-96 -92L-88 -250Q-70 -290 0 -290Q70 -290 88 -250L96 -92Q0 -68 -96 -92Z', CREAM)}
  ${limb('M-86 -238Q-160 -210 -150 -120', SKIN, 38)}${dot(-150, -120, 27, SKIN)}
  ${p('M-106 -430Q-108 -520 0 -524Q108 -520 106 -430Q110 -320 60 -276Q0 -240 -60 -276Q-110 -320 -106 -430Z', SKIN)}${p(`M-104 -396Q-100 -300 -58 -262Q0 ${-226 + m * 34} 58 -262Q100 -300 104 -396Q74 -366 44 -368Q0 -386 -44 -368Q-74 -366 -104 -396Z`, '#231a16')}
  ${`<ellipse cx="0" cy="${-318 + m * 8}" rx="${30 + m * 14}" ry="${8 + m * 40}" fill="${K}" stroke="${K}" stroke-width="8"/>`}${m > 0.3 ? `<path d="M-26 ${-340 - m * 10}h52v12h-52z" fill="#fff"/><ellipse cx="0" cy="${-296 + m * 16}" rx="20" ry="${10 * m}" fill="${RED}"/>` : ''}
  ${p('M-104 -446H104L92 -398Q56 -380 14 -404Q0 -412 -14 -404Q-56 -380 -92 -398Z', K)}${p('M-78 -432l34 0M34 -432l34 0', 'none', 7, '#8b8590')}${p('M-112 -448Q-112 -560 0 -562Q112 -560 112 -448Q0 -484 -112 -448Z', '#8d8792')}${p('M-34 -474Q0 -510 34 -474', 'none', 9)}
  ${limb('M86 -238Q160 -200 74 -196', SKIN, 38)}${g(34, -222, 1, -28, `${p('M-14 0h28l-6 96h-16Z', '#4b4650', 7)}${p('M-38 -8Q-42 -84 0 -86Q42 -84 38 -8Q0 10 -38 -8Z', '#c9c5cf', 8)}<path d="M-36 -46h72M-30 -26h60M-28 -66h56M0 -84v88" stroke="${K}" stroke-width="5"/>`)}${dot(62, -186, 28, SKIN)}`);

const FL = 1470; // the floor
const room = (x, w, wall, inner = '') => `<rect x="${x}" y="700" width="${w}" height="${FL - 700}" fill="${wall}"/><rect x="${x}" y="${FL - 34}" width="${w}" height="34" fill="${K}" opacity=".25"/>${inner}`;
const house = (night, w = 1080) => { const br = night ? '#3b1f25' : '#a34b43'; return `<rect x="-400" y="${FL}" width="${w + 800}" height="900" fill="${br}"/><rect x="-400" y="${FL}" width="${w + 800}" height="26" fill="${K}"/>${Array.from({ length: 9 }, (_, r) => Array.from({ length: 24 }, (_, i) => `<rect x="${-400 + i * 100 + (r % 2) * 50}" y="${FL + 40 + r * 48}" width="88" height="36" rx="5" fill="${K}" opacity=".13"/>`).join('')).join('')}<path d="M-400 700H${w + 400}" stroke="${K}" stroke-width="26"/>`; };
const box = (x, y, w, h, t = '') => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${p(`M0 0H${w}V${-h}H0Z`, '#c89b62')}<rect x="${w / 2 - 16}" y="${-h}" width="32" height="${h}" fill="#e8cf9f" opacity=".8"/>${t ? `<text x="${w / 2}" y="${-h / 2 + 16}" text-anchor="middle" font-family="D" font-weight="900" font-size="46" fill="${K}">${t}</text>` : ''}</g>`;
const waves = (x, y, k, dir, col) => [0, 1, 2].map((i) => { const q = (k * 1.6 + i / 3) % 1, r = 60 + q * 260; return `<path d="M${x + dir * r * 0.7} ${y - r * 0.7}A${r} ${r} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * r * 0.7} ${y + r * 0.7}" fill="none" stroke="${col}" stroke-width="${16 * (1 - q) + 4}" stroke-linecap="round" opacity="${(1 - q).toFixed(2)}"/>`; }).join('');
const text = (lines, { ink = CREAM, y = 330, k = 9 } = {}) => lines.map(([s, size, col, at = 0], i) => { const e = spring((k - at) * 1.15), yy = y + lines.slice(0, i + 1).reduce((n, l) => n + l[1] * 0.88, 0) - lines[0][1] * 0.6; return k < at ? '' : `<g transform="translate(74 ${yy.toFixed(1)}) scale(${(0.72 + 0.28 * e).toFixed(3)})"><text font-family="D" font-weight="900" font-size="${size}" letter-spacing="-3" fill="${col ?? ink}">${s}</text></g>`; }).join('');

export const draw = (t, cat) => {
  let bg = '#141a2c', world = '', front = '', cam = [540, 960, 1, 0], sx = 0, sy = 0;
  const beat = Math.abs(Math.sin(t * 9.2)), bed = (y, who) => `${p(`M600 ${FL - 8}V${FL - 210}M1040 ${FL - 8}V${FL - 130}`, 'none', 20, '#6b4a33')}${g(820, FL - 96 + y, 1, y / -9, `${p('M-216 0V-54Q-216 -74 -196 -74H196Q216 -74 216 -54V0Z', CREAM)}${p('M-212 -72Q-206 -136 -140 -136Q-84 -136 -80 -72Z', '#fff')}${who}${p('M-96 -70Q-60 -170 60 -156Q200 -150 214 -70V-6H-96Z', '#4c6a8c')}`)}`;
  const flatL = room(0, 540, '#4a2b35', `<rect x="340" y="800" width="150" height="190" fill="${RED}" stroke="${K}" stroke-width="9"/><text x="415" y="930" text-anchor="middle" font-family="D" font-weight="900" font-size="110" fill="${K}">316</text>`);
  const frame = (r, y = 0) => g(905, 860 + y, 1, r, p('M-80 0H80V150H-80Z', GOLD) + p('M-54 112l34 -56l26 34l22 -24l30 46Z', '#6f95b3', 6)), flatR = (r, y) => room(540, 540, '#2b3a55', frame(r, y));
  const wall = `<rect x="526" y="700" width="28" height="${FL - 700}" fill="${K}"/>`;
  if (t < 1.95) { // resolution
    const z = Math.sin(t * 2.4) * 5;
    world = `${flatL}${flatR(0)}${g(395, FL - 6, 1, 0, amp(3, beat * 0.3))}${g(190, FL - 6, 1, 0, rush(cat, 'smug', 'M90 -250Q150 -300 146 -268', beat * 8))}${bed(z * 0.4, `<clipPath id="inbed"><rect x="-400" y="-400" width="800" height="392"/></clipPath><g clip-path="url(#inbed)">${g(-146, 190, 0.62, -8, `<g transform="rotate(-62 0 -400)">${neighbour({ mood: 'sleep', legs: false, armL: 'M0 -100L0 -100', armR: 'M0 -100L0 -100' })}</g>`)}</g>`)}${wall}${[0, 1, 2].map((i) => { const q = (t * 0.6 + i / 3) % 1; return `<text x="${760 + q * 90}" y="${1180 - q * 150}" font-family="D" font-weight="900" font-size="${50 + q * 60}" fill="${CREAM}" opacity="${(1 - q).toFixed(2)}">z</text>`; }).join('')}`;
    front = text([['RUSH’s New Year’s resolution:', 92, GOLD], ['LOUDER.', 330]], { k: 9 });
  } else if (t < 3.35) { // the knob
    const k = t - 1.95, steps = [0.4, 0.65, 0.87, 1.07], n = steps.filter((s) => k >= s).length, v = [3, 5, 7, 9, 11][n], last = n ? steps[n - 1] : -1, tw = v - 2 * (1 - out((k - last) / 0.09)) * (n ? 1 : 0);
    const push = 1 + io(k / 1.4) * 0.12; cam = [540, 960, push, 0]; bg = '#4a2b35';
    world = `<rect x="-200" y="-200" width="1500" height="2400" fill="#4a2b35"/><rect x="60" y="760" width="960" height="900" rx="60" fill="#1b181f" stroke="${K}" stroke-width="16"/><rect x="110" y="820" width="860" height="470" rx="26" fill="${GOLD}" stroke="${K}" stroke-width="14"/>${Array.from({ length: 12 }, (_, i) => { const a = (-130 + i * 24 - 90) * Math.PI / 180; return `<text x="${400 + Math.cos(a) * 218}" y="${1064 + Math.sin(a) * 200 + 18}" text-anchor="middle" font-family="D" font-weight="900" font-size="${i === 11 ? 76 : 54}" fill="${i === 11 ? '#b3121f' : K}">${i}</text>`; }).join('')}
      ${g(400, 1064, 1, -130 + tw * 24, `<circle r="140" fill="${K}"/><circle r="112" fill="#39343d"/><path d="M0 -40V-112" stroke="${CREAM}" stroke-width="20" stroke-linecap="round"/>`)}${limb(`M1200 1560Q760 1500 ${515 + Math.sin(tw) * 14} 1150`, '#26222a', 120)}${dot(505 + Math.sin(tw) * 14, 1128, 74, '#fff', 14)}<text x="800" y="1140" text-anchor="middle" font-family="D" font-weight="900" font-size="${v === 11 ? 330 : 270}" fill="${v === 11 ? '#b3121f' : K}">${v}</text>`;
    front = text([['LOUDER.', 330]], { k: 9 });
  } else if (t < 5.75) { // boom
    const k = t - 3.35, sh = Math.max(0.35, 1 - k / 1.2) * 15; sx = Math.sin(t * 71) * sh; sy = Math.cos(t * 83) * sh; bg = '#2a0f14';
    const jump = -Math.abs(Math.sin(t * 11)) * 74, fall = Math.min(1, Math.max(0, k - 0.5) / 0.35);
    world = `${flatL}${flatR(Math.sin(t * 40) * 7 + fall * 48, fall ** 2 * 440)}${g(395, FL - 6 - beat * 10, 1.06, Math.sin(t * 33) * 2, amp(11, beat))}${g(190, FL - 6, 1, 0, rush(cat, 'love', 'M90 -250Q170 -330 128 -404', Math.sin(t * 18.4) * 22))}${waves(520, 1330, t, 1, RED)}${bed(jump, g(-6, -40, 0.8, Math.sin(t * 25) * 5, neighbour({ mood: 'shock', legs: false, hair: 1, armL: 'M-78 -250Q-170 -300 -150 -400', armR: 'M78 -250Q170 -300 150 -400' })))}${wall}${p(`M540 ${820}l-26 70l44 50l-36 80l30 60`, 'none', 10, CREAM)}`;
    front = text([['LOUDER.', 322 + beat * 12, RED]], { k: 9 });
  } else if (t < 8) { // move
    const k = t - 5.75, walk = io((k - 1.5) / 0.7);
    world = `${flatL}${room(540, 540, '#2b3a55', `<path d="M825 862h160v150h-160z" fill="#22304a"/>`)}${g(395, FL - 6, 1, 0, amp(11, beat * 0.4))}${g(190, FL - 6, 1, 0, rush(cat, k > 1.1 ? 'cry' : 'smug', k > 1.1 ? `M90 -250Q190 -330 ${170 + Math.sin(t * 14) * 26} -420` : 'M90 -250Q150 -300 146 -268', beat * 6))}${wall}${box(600, FL - 6, 190, 150, 'CUPS')}${box(620, FL - 156, 150, 120)}${g(890 + walk * 330, FL - 6 - Math.abs(Math.sin(walk * 12)) * 16, 0.98, 0, `${neighbour({ mood: 'tired', armL: 'M-78 -250Q-120 -170 -70 -150', armR: 'M78 -250Q120 -170 70 -150' })}${box(-105, -86, 210, 150, 'EARS')}`)}`;
    front = text([['His neighbour’s resolution:', 98, GOLD], ['MOVE.', 330, CREAM, 0.5]], { k });
  } else { // the new flat
    const k = t - 8, pan = io((k - 2) / 0.35), loud = k > 2.35 && k < 5.1, q = k - 2.35, rest = k >= 5.1; bg = '#bfe0ee';
    if (loud) { const sh = Math.max(0.3, 1 - q) * 14; sx = Math.sin(t * 71) * sh; sy = Math.cos(t * 83) * sh; }
    const open = loud ? 0.55 + 0.45 * Math.abs(Math.sin(t * 13)) : 0.05, W = 700; cam = [mix(144, W + 20, pan), 960, 1, 0];
    world = `${house(false, 1500)}${room(-400, W + 400, '#f3e6c8', `<rect x="-170" y="800" width="230" height="260" fill="#e9f7ff" stroke="${K}" stroke-width="12"/><path d="M-55 800v260M-170 930h230" stroke="${K}" stroke-width="9"/><circle cx="0" cy="860" r="26" fill="${GOLD}"/>`)}${room(W, 900, '#5a2028', `<rect x="${W + 370}" y="800" width="150" height="190" fill="${RED}" stroke="${K}" stroke-width="9"/><text x="${W + 445}" y="930" text-anchor="middle" font-family="D" font-weight="900" font-size="110" fill="${K}">316</text>`)}
      ${box(-60, FL - 6, 180, 150, 'CUPS')}${box(-40, FL - 156, 140, 110)}${box(-280, FL - 6, 190, 170, 'EARS')}${g(400, FL - 6 + (loud ? -Math.abs(Math.sin(t * 11)) * 20 : 0), 1.02, 0, neighbour({ mood: loud ? 'shock' : rest ? 'stare' : k < 1 ? 'calm' : 'sleep', hair: loud ? 1 : 0, ...(loud ? { armL: 'M-78 -250Q-190 -330 -112 -392', armR: 'M78 -250Q190 -330 112 -392' } : !rest && k > 1 ? { armL: 'M-78 -250Q-130 -170 -40 -170', armR: 'M78 -250Q130 -170 40 -170' } : {}) }))}
      ${loud ? waves(W + 40, 1240, t, -1, RED) : ''}<rect x="${W - 14}" y="700" width="28" height="${FL - 700}" fill="${K}"/>${g(W + 220, FL - 6, 1.06, 0, dip(open, loud ? Math.sin(t * 13) * 5 : 0))}`;
    if (k < 2.1) front = text([['New flat.', 230, K], ['So quiet.', 230, K, 0.75]], { k: k < 0.05 ? 0.05 : k + 0.12 });
    else if (loud) front = text([['TIME TO JUMP', 205, '#b3121f'], ['THIS SHIP!', 270, '#b3121f', 0.55]], { k: q + 0.1, y: 320 });
    else if (rest) front = text([['There are', 250, K], ['two of us.', 250, K]], { k: k - 5.1 + 0.08 });
  }
  if (t < 1.95 || (t >= 3.35 && t < 8)) { world = `${house(true)}${world}`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="${bg}"/>${t < 1.95 || (t >= 5.75 && t < 8) ? Array.from({ length: 16 }, (_, i) => `<circle cx="${(i * 397 + 60) % 1080}" cy="${(i * 151 + 20) % 660}" r="${2 + (i % 3)}" fill="${CREAM}" opacity=".5"/>`).join('') : ''}
    <g transform="translate(${(540 + sx).toFixed(1)} ${(960 + sy).toFixed(1)}) scale(${cam[2]}) translate(${-cam[0]} ${-cam[1]})">${world}</g>${front}</svg>`;
};
