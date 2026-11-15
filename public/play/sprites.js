/* Bleeding Debts 316 · pixel sprites for /play/, drawn from the band's own avatars:
   RUSH (straw hat with the Romanian ribbon, bushy brows, headphones, the red Orthodox Study Bible),
   D.I.P. (cap, white band, black shades, long hair, black robe with a cross, microphone),
   Mr. D.O.M. (the monkey: red dotted bandana, gold-rimmed shades, big grin).
   Each sprite is a 16×24 grid of palette letters, turned into small canvases once and scaled up pixel-sharp. */
window.Sprites = (() => {
  const PAL = {
    k: '#111114', K: '#34343c', w: '#f2f2f2', s: '#e2b48c', S: '#c08a68', r: '#d62839', R: '#8f1622', y: '#d4a937', Y: '#ffd166',
    h: '#e8c25a', H: '#b8913a', b: '#2a5bd7', g: '#6b6b75', G: '#b5b5bd', m: '#3a1d12', n: '#7a2a2c', e: '#5a3522', p: '#e5737f',
  };
  const HEAD = {
    rush: [
      '....hhhhhhhh....', '...hhHHHHHHhh...', '...hrryybbhhh...', '.HHhhhhhhhhhhHH.', '..HHHHHHHHHHHH..', '...ssssssssss...',
      '..ksssssssssssk.', '..kkkkssskkkksk.', '..ksswkssswkssk.', '.gksssssssssskg.', '.gksskkkkkssskg.', '..ksssskksssk...',
    ],
    dip: [
      '....kkkkkkkk....', '...kkkkkkkkkk...', '..kkkkkkkkkkkkk.', '..wwwwwwwwwwkkkk', '..kssssssssssk..', '.kskkkkkkkkkksk.',
      '.kskkGkkkkGkksk.', '.kkssssssssssk..', '.kkssskkkksssk..', '.kkssswwwssssk..', '.kkkssssssskkk..', '.kkkkkssskkkkk..',
    ],
    dom: [
      '....rrrrrrrr....', '...rrwrrwrrwr...', '..rrrrrrrrrrrrrr', '.kkkkkkkkkkkkkr.', '.kkksssssssskkk.', '.kkyyyyyyyyyykk.',
      'kSkkkkkykkkkkSk.', 'kSkssssssssssSk.', '.kkssssmmsssskk.', '.kksmwwwwwwmskk.', '..ksssmmmmsssk..', '...kkkssssskk...',
    ],
  };
  const BODY = {
    rush: ['...kKKRRRRKKk...', '..KKKRRyRRRKKK..', '.sKKKRyyyRRKKKs.', '.sKKKRRyRRRKKKs.', '..KKKRRyRRRKKK..', '..KKKRRRRRRKKK..', '..KKKKKKKKKKKK..', '...KKKKKKKKKK...'],
    dip: ['.kkkkkwkkkkkk.G.', '.kkkkwwwkkkkk.G.', '.kkkkkwkkkkkkGG.', '.skkkkwkkkkkkss.', '..kkkkkkkkkkk...', '..kkkkwkkkkkk...', '..kkkkkkkkkkk...', '...kkkkkkkkk....'],
    dom: ['...kkkkkkkkkk...', '..kkkkkSSkkkkk..', '.skkkkSSSSkkkks.', '.skkkkSSSSkkkks.', '..kkkkkSSkkkkk..', '..kkkkkkkkkkkk.k', '...kkkkkkkkkk.k.', '...kkkkkkkkkkk..'],
  };
  // legs: pants letter P, shoes letter F, replaced per hero
  const LEGS = {
    idle: ['....PPP..PPP....', '....PPP..PPP....', '...FFFF..FFFF...', '...FFFF..FFFF...'],
    run1: ['....PPP.PPP.....', '...PPP...PPP....', '..FFFF....FFFF..', '................'],
    run2: ['.....PPPPPP.....', '.....PPPPPP.....', '.....FFFFFF.....', '.....FFFFFF.....'],
    jump: ['...PPPP.PPPP....', '...FFF....FFF...', '................', '................'],
  };
  const LEGCOL = { rush: ['K', 'w'], dip: ['k', 'w'], dom: ['k', 'S'] };
  const grid = (rows, scale = 1) => {
    const c = document.createElement('canvas'); c.width = 16 * scale; c.height = rows.length * scale;
    const g = c.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x * scale, y * scale, scale, scale); } }));
    return c;
  };
  const mirror = (c) => { const m = document.createElement('canvas'); m.width = c.width; m.height = c.height; const g = m.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0); return m; };
  const cache = {};
  const hero = (who, frame) => {
    const key = `${who}:${frame}`;
    if (!cache[key]) {
      const [P, F] = LEGCOL[who];
      const legs = LEGS[frame].map((r) => r.replace(/P/g, P).replace(/F/g, F));
      const c = grid([...HEAD[who], ...BODY[who], ...legs]);
      cache[key] = [c, mirror(c)];
    }
    return cache[key];
  };
  // draw a hero with feet at (cx, fy), h px tall (24 grid rows), facing left when face < 0
  const drawHero = (g, who, frame, cx, fy, h, face = 1) => {
    const [r, l] = hero(who, frame); const sc = h / 24;
    const was = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
    g.drawImage(face < 0 ? l : r, Math.round(cx - 8 * sc), Math.round(fy - 24 * sc), Math.round(16 * sc), Math.round(24 * sc));
    g.imageSmoothingEnabled = was;
  };
  // small items and enemies
  const ITEMS = {
    banana: ['................', '..........kk....', '.........kYk....', '........kYYk....', '.......kYYk.....', '.....kkYYYk.....', '..kkkYYYYk......', '.kYYYYYYk.......', '..kkkkkk........', '................'],
    gold: ['................', '..........kk....', '.........kYk....', '........kYwk....', '.......kYYk.....', '.....kkYwYk.....', '..kkkYYYYk......', '.kYwYYYYk.......', '..kkkkkk........', '................'],
    coffee: ['................', '.....w..w.......', '......w..w......', '.....w..w.......', '...kkkkkkkk.....', '...kwwwwwwkkk...', '...kwRRRRwk.k...', '...kwRRRRwk.k...', '...kwwwwwwkkk...', '....kkkkkk......'],
    note: ['................', '.......kkkkk....', '.......kwwwk....', '.......k...k....', '.......k...k....', '.......k...k....', '....kkkk.kkk....', '...kwwwk.kwk....', '....kkk..kk.....', '................'],
  };
  const COLLECTOR = {
    a: ['.....kkkkkk.....', '....kkkkkkkk....', '...kkkkkkkkkk...', '.....ssssss.....', '.....swsswsk....', '.....ssssss.....', '......sKKs......', '....KKKwwKKK....', '...KKKKrrKKKK...', '...KKKKrrKKKK...', '..sKKKKKKKKKKs..', '..sKKKKKKKKKKyy.', '....KKKKKKKKyRRy', '....KKK..KKKyRRy', '....KKK..KKK.yy.', '...kkkk..kkkk...'],
    b: ['.....kkkkkk.....', '....kkkkkkkk....', '...kkkkkkkkkk...', '.....ssssss.....', '.....swsswsk....', '.....ssssss.....', '......sKKs......', '....KKKwwKKK....', '...KKKKrrKKKK...', '...KKKKrrKKKK...', '..sKKKKKKKKKKs..', '..sKKKKKKKKKKyy.', '....KKKKKKKKyRRy', '.....KKKKKK.yRRy', '.....KKKKKK..yy.', '....kkkkkkkk....'],
  };
  const itemCache = {};
  const drawItem = (g, name, cx, cy, size) => {
    if (!itemCache[name]) itemCache[name] = grid(ITEMS[name]);
    const c = itemCache[name], sc = size / 16; const was = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
    g.drawImage(c, Math.round(cx - 8 * sc), Math.round(cy - c.height * sc / 2), Math.round(16 * sc), Math.round(c.height * sc)); g.imageSmoothingEnabled = was;
  };
  const collCache = {};
  const drawCollector = (g, frame, x, y, w, face) => {
    if (!collCache[frame]) { const c = grid(COLLECTOR[frame]); collCache[frame] = [c, mirror(c)]; }
    const [r, l] = collCache[frame], sc = w / 16; const was = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false;
    g.drawImage(face < 0 ? l : r, Math.round(x), Math.round(y), Math.round(16 * sc), Math.round(16 * sc)); g.imageSmoothingEnabled = was;
  };
  return { drawHero, drawItem, drawCollector, PAL };
})();
