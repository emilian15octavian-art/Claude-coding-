/* 🏷️ Signature-logo compositor for the admin studios (band request, 4 Dec 2026: the same logo on every post).
   Reads /brand-signature.json (config + hash, from src/content/settings/brand-signature.json), draws the band mark
   (the path of the <symbol id="logo"> in /logo.svg, as a canvas Path2D: no <img>, no blob: image, no inline style)
   in the configured corner, and returns the signed result plus `brand: { sig }` for the Studio item.
   The Courier holds media whose brand.sig does not match the current hash (worker/brand.js), approved or not.
   API (window.BrandSig):
     load()                         → { config, hash }       (verifies the served hash against the config)
     stamp(ctx, width, height)      → draws the mark on a 2D context you already drew the frame on
     signImage(fileOrBlob, type?)   → { blob, brand: { sig } } (JPEG by default)
     overlay(width, height)         → PNG Blob with only the mark (transparent), for ffmpeg.wasm overlay on videos
     placement(width, height)       → { x, y, w, h } of the mark (for previews) */
(() => {
  // Same canonical form as worker/brand.js (keys sorted, "_note" and "hash" ignored): the hashes must agree.
  const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).filter((k) => !k.startsWith('_') && k !== 'hash').sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));
  const sigHash = async (cfg) => {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(cfg)));
    return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  let state = null;
  async function load() {
    if (state) return state;
    const res = await fetch('/brand-signature.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`Signature config not available (${res.status})`);
    const config = await res.json();
    const hash = await sigHash(config);
    if (config.hash && config.hash !== hash) throw new Error('Signature config hash does not match its fields: rebuild the site');
    const svg = await (await fetch(config.mark)).text();
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const sym = doc.getElementById(config.symbol) || doc.querySelector('symbol, svg');
    const vb = String(sym?.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    const paths = [...(sym?.querySelectorAll('path') ?? [])].map((p) => ({ d: new Path2D(p.getAttribute('d') || ''), rule: p.getAttribute('fill-rule') === 'evenodd' ? 'evenodd' : 'nonzero' }));
    if (vb.length !== 4 || !paths.length) throw new Error('Band mark not found in the logo file');
    state = { config, hash, vb, paths };
    return state;
  }
  function placement(width, height) {
    if (!state) throw new Error('Call BrandSig.load() first');
    const { config: c, vb } = state;
    const short = Math.min(width, height);
    const w = Math.round(short * c.sizePct / 100), h = Math.round(w * vb[3] / vb[2]);
    const m = Math.round(short * c.marginPct / 100);
    const bottom = Math.max(m, Math.round(height * (c.safeBottomPct || 0) / 100)); // above the platform's caption/buttons
    const right = c.corner.endsWith('right'), top = c.corner.startsWith('top');
    return { x: right ? width - w - m : m, y: top ? m : height - h - bottom, w, h };
  }
  function stamp(ctx, width, height) {
    const { config: c, vb, paths } = state;
    const p = placement(width, height);
    ctx.save();
    ctx.globalAlpha = c.opacity ?? 1;
    if (c.backing === 'shadow') { ctx.shadowColor = c.shadowColor || 'rgba(0,0,0,0.6)'; ctx.shadowBlur = Math.max(2, Math.round(p.w * 0.04)); }
    ctx.translate(p.x, p.y);
    ctx.scale(p.w / vb[2], p.h / vb[3]);
    ctx.translate(-vb[0], -vb[1]);
    ctx.fillStyle = c.color || '#ffffff';
    for (const path of paths) ctx.fill(path.d, path.rule);
    ctx.restore();
    return p;
  }
  const toBlob = (canvas, type, q) => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Could not encode the image'))), type, q));
  async function signImage(file, type = 'image/jpeg') {
    await load();
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    stamp(ctx, canvas.width, canvas.height);
    return { blob: await toBlob(canvas, type, 0.92), brand: { sig: state.hash } };
  }
  async function overlay(width, height) {
    await load();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    stamp(canvas.getContext('2d'), width, height);
    return { blob: await toBlob(canvas, 'image/png'), brand: { sig: state.hash } };
  }
  window.BrandSig = { load, stamp, signImage, overlay, placement, canonical, sigHash };
})();
