// Pronouncing-dictionary lookups off the main thread. Loads www/data/words.txt once (about 1 MB),
// then answers { id, words } with { id, codes } where each code is syllables + stressed vowel, or null.
let map = null, loading = null;
async function load(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const txt = await res.text(), m = new Map();
  for (const line of txt.split('\n')) {
    const tab = line.indexOf('\t'); if (tab < 0) continue;
    const code = line.slice(0, tab);
    for (const w of line.slice(tab + 1).split(' ')) m.set(w, code);
  }
  map = m;
}
self.onmessage = async (e) => {
  const { id, url, words } = e.data;
  try {
    if (!map) { loading = loading || load(url); await loading; }
    self.postMessage({ id, codes: words.map((w) => map.get(w) || null) });
  } catch (err) { loading = null; self.postMessage({ id, error: String(err && err.message || err) }); }
};
