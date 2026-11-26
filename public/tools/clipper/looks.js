/* 🎨 Band looks: colour grades taken from the official videos (26 Nov 2026), shared by the admin Hook Reel studio
   (ffmpeg.wasm) and scripts/tools/lyric-reel.mjs (ffmpeg), so a reel made by hand and one made by the hive look the same.
   Every filter here exists in both ffmpeg and ffmpeg.wasm. No single quotes (args go to ffmpeg without a shell).
   - killer-maze: cold blue/teal rooftops, some black and white, dark edges
   - cornucopium: deep green night, crushed blacks
   - gray-gatz-be: warm, high contrast, slightly faded
   - insurrexion-mania: teal sky, saturated, a little psychedelic
   Lyrics in all official videos: small yellow lines, sentence case, low and centred. On reels: the site font (Nunito),
   the same lemon yellow, a bit larger so it reads on a phone. */
(function (root) {
  const LOOKS = {
  'killer-maze': { label: 'Killer Maze (cold blue)', vf: 'colorbalance=rs=-0.12:gs=0.02:bs=0.18:rm=-0.08:bm=0.12,eq=contrast=1.12:saturation=0.75:brightness=-0.05,vignette=PI/4.5,noise=alls=7:allf=t' },
  cornucopium: { label: 'Cornucopium (dark green)', vf: 'colorchannelmixer=rr=0.55:rg=0.25:gr=0.1:gg=0.95:br=0.05:bg=0.2:bb=0.5,eq=contrast=1.22:brightness=-0.1:saturation=0.95,vignette=PI/4,noise=alls=8:allf=t' },
  'gray-gatz-be': { label: 'Gray Gatz Be (warm contrast)', vf: 'eq=contrast=1.3:saturation=0.85:brightness=-0.06:gamma=0.9,colorbalance=rs=0.08:bs=-0.06:rh=0.05,vignette=PI/4,noise=alls=8:allf=t' },
  'insurrexion-mania': { label: 'InsurREXtion (teal, psychedelic)', vf: 'colorbalance=rs=-0.15:gs=0.08:bs=0.12:rh=-0.1:gh=0.1:bh=0.08,eq=contrast=1.15:saturation=1.35:brightness=-0.03,vignette=PI/5,noise=alls=7:allf=t' },
  bw: { label: 'Black and white', vf: 'hue=s=0,eq=contrast=1.25:brightness=-0.04,vignette=PI/4,noise=alls=10:allf=t' },
  none: { label: 'No grade', vf: 'null' },
};

  // Lyric text style from the official videos
  const LYRIC_STYLE = { font: 'Nunito', weight: 900, color: '#E9F23A', size: 66, sentenceCase: true, lowMargin: 470 };
  const lookFor = (key) => (LOOKS[key] ?? LOOKS.none).vf;
  const api = { LOOKS, LYRIC_STYLE, lookFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ClipLooks = api;
})(typeof window !== 'undefined' ? window : globalThis);
