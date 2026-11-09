/* Pure, testable ffmpeg argument builders for Clipper Studio.
   Works in the browser (window.ClipBuild) and in Node (module.exports) so a simulation can check it.
   Key rule: args are passed to ffmpeg WITHOUT a shell, so filter expressions use NO single quotes,
   and any comma inside a filter parameter (e.g. between(t,a,b), min(a,b)) is escaped as "\,". */
(function (root) {
  const reframe = (P) => `scale=${P.w}:${P.h}:force_original_aspect_ratio=increase,crop=${P.w}:${P.h},setsar=1`;

  // overlays: [{ from, to, x, y }] in draw order; input 0 is the video, overlay PNGs are inputs 1..N.
  function filterComplex(P, overlays, punch) {
    let chain = `[0:v]${reframe(P)}`;
    if (punch) chain += `,zoompan=z=min(zoom+0.0006\\,1.08):d=1:x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2):s=${P.w}x${P.h}`;
    if (!overlays.length) return { complex: `${chain}[vout]`, out: 'vout', inputs: 0 };
    const parts = [`${chain}[b0]`];
    let label = 'b0';
    overlays.forEach((o, i) => {
      const out = i === overlays.length - 1 ? 'vout' : `b${i + 1}`;
      const en = `enable=between(t\\,${(+o.from).toFixed(2)}\\,${(+o.to).toFixed(2)})`;
      parts.push(`[${label}][${i + 1}:v]overlay=${o.x}:${o.y}:${en}[${out}]`);
      label = out;
    });
    return { complex: parts.join(';'), out: 'vout', inputs: overlays.length };
  }

  // Full exec args. overlayFiles: array of filenames already written to the ffmpeg FS (PNG).
  function argsFor({ start, len, P, overlays = [], overlayFiles = [], punch = false, out }) {
    const fc = filterComplex(P, overlays, punch);
    const a = ['-ss', String(start), '-i', 'in', '-t', String(len)];
    for (const f of overlayFiles) a.push('-i', f);
    if (fc.inputs > 0) a.push('-filter_complex', fc.complex, '-map', `[${fc.out}]`, '-map', '0:a?');
    else a.push('-vf', reframe(P) + (punch ? `,zoompan=z=min(zoom+0.0006\\,1.08):d=1:x=iw/2-(iw/zoom/2):y=ih/2-(ih/zoom/2):s=${P.w}x${P.h}` : ''));
    a.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', out);
    return a;
  }

  // Plain reframe only — the always-works fallback.
  function baseArgs({ start, len, P, out }) {
    return ['-ss', String(start), '-i', 'in', '-t', String(len), '-vf', reframe(P), '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-shortest', out];
  }

  const api = { reframe, filterComplex, argsFor, baseArgs };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClipBuild = api;
})(typeof window !== 'undefined' ? window : globalThis);
