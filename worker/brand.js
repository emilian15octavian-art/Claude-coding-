// 🏷️ Brand signature: the same logo in the same corner on every post (band request, 4 Dec 2026).
// Config: src/content/settings/brand-signature.json, served (with its hash) at /brand-signature.json by
// src/pages/brand-signature.json.ts. The admin compositor (public/admin/brand.js, canvas only) stamps the mark and gives
// the item `brand: { sig: <hash> }`; the PC pipeline does the same. The worker cannot composite pixels for free, so it
// only checks: the Courier's pre-publish gate (brandGate) holds every due media item whose brand.sig does not match the
// current config hash, with a reason and a Claude-desk alert. Band approval does NOT skip it (approved items still need
// the logo). Text-only posts are exempt. The gate is OFF until the band turns it on (`BRAND_GATE=on`, Cloudflare variable): the admin "apply logo" button (TT-6) must exist first, or every autopilot photo/reel would be held.
//
// Admin API (behind the admin gate, worker/hivecmd.js):
//   GET  /api/fans/admin/brand → { config, hash, state: 'ok' | 'config unreadable', unsigned: [{ id, status, when, by, kind, reason, line }] }
//   POST /api/fans/admin/brand { id, sig, media?: { url, type } } → { ok, item } (after the admin applied the logo:
//        stamps the item with the signature, swaps in the signed media, and puts a brand-held item back in the queue)
const canonical = (v) => (Array.isArray(v) ? `[${v.map(canonical).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).filter((k) => !k.startsWith('_') && k !== 'hash').sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}` : JSON.stringify(v));
export { canonical };
// 16 hex characters of SHA-256 over the canonical config (keys sorted; "_note" and "hash" ignored). Same in the browser.
export const sigHash = async (cfg) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(cfg)));
  return [...new Uint8Array(d)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
};
let cache = { t: 0, v: null };
export const loadSignature = async (env) => {
  if (cache.v && Date.now() - cache.t < 5 * 60e3) return cache.v;
  try {
    const r = await env.ASSETS.fetch(new Request('https://x/brand-signature.json'));
    if (!r.ok) return null;
    const cfg = await r.json();
    if (!cfg?.mark || !cfg?.corner) return null;
    cache = { t: Date.now(), v: { config: cfg, hash: await sigHash(cfg) } };
    return cache.v;
  } catch { return null; } // unreadable config: the gate holds media (never posts unsigned)
};
export const resetSignatureCache = () => { cache = { t: 0, v: null }; };

// Media = anything with pixels: a photo/video link, a Drive reel, carousel slides, or a Promoter reel/carousel/card.
export const isMediaItem = (x) => !!(x?.media?.url || x?.media?.drive || (Array.isArray(x?.media?.urls) && x.media.urls.length) || x?.reel || x?.card);
export const brandIssue = (x, hash) => {
  if (!isMediaItem(x)) return null; // text-only posts are exempt
  if (!hash) return 'signature logo config unreadable (/brand-signature.json): media held until it loads';
  const sig = x.brand?.sig;
  if (!sig) return 'no signature logo on the media: apply the logo in the admin (🏷️ Apply logo), then it goes out';
  if (sig !== hash) return `signature logo is from an older config (${String(sig).slice(0, 16)} ≠ ${hash}): apply the logo again`;
  return null;
};

// The Courier's pre-publish gate: due, queued media items that never reached a platform and fail brandIssue are held.
// Returns how many were held. One desk alert per item (deskAdd ignores a repeat while the job is open).
export const brandGate = async (env, list, now = Date.now()) => {
  if (env.BRAND_GATE !== 'on') return 0;
  const sig = await loadSignature(env);
  const { deskAdd } = await import('./desk.js');
  let held = 0;
  for (const x of list) {
    if (x.status !== 'queued' || Date.parse(x.when) > now + 36e5) continue;
    if ((x.platforms ?? []).some((p) => x.results?.[p]?.ok)) continue; // already out somewhere: the rest of it is the same media
    const why = brandIssue(x, sig?.hash);
    if (!why) continue;
    x.status = 'held'; x.held = { issues: [why], brand: true, at: new Date(now).toISOString() };
    held++;
    await deskAdd(env, `🏷️ Signature logo gate held a post (${x.kind || x.media?.type || 'media'} by ${x.by || 'band'}, due ${String(x.when).slice(0, 16)}): "${String(x.text || '').split('\n')[0].slice(0, 80)}". Reason: ${why}`, 'courier', `brand-${x.id}`);
  }
  return held;
};

export const brandState = async (env) => {
  const sig = await loadSignature(env);
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  const unsigned = list.filter((x) => ['queued', 'held', 'proposed'].includes(x.status) && brandIssue(x, sig?.hash)).slice(-50)
    .map((x) => ({ id: x.id, status: x.status, when: x.when, by: x.by || 'band', kind: x.kind || x.media?.type || 'media', reason: brandIssue(x, sig?.hash), line: String(x.text || '').split('\n')[0].slice(0, 90) }));
  return { config: sig?.config ?? null, hash: sig?.hash ?? null, state: sig ? 'ok' : 'config unreadable', unsigned };
};

export const brandStamp = async (env, body) => {
  const sig = await loadSignature(env);
  if (!sig) throw new Error('Signature config unreadable: cannot stamp');
  if (String(body?.sig || '') !== sig.hash) throw new Error('This signature does not match the current config: reload the admin and apply the logo again');
  const list = (await env.WALL.get('studio', 'json')) ?? [];
  const item = list.find((x) => x.id === String(body?.id || '') && ['queued', 'held', 'proposed'].includes(x.status));
  if (!item) throw new Error('No such post waiting in the Studio');
  if (body.media?.url) {
    let u; try { u = new URL(String(body.media.url)); } catch { throw new Error('Signed media link is not a valid URL'); }
    if (u.protocol !== 'https:') throw new Error('Signed media must be an https link');
    item.media = { ...(item.media?.drive ? {} : item.media ?? {}), url: u.toString(), type: body.media.type === 'video' ? 'video' : 'image' };
  }
  item.brand = { sig: sig.hash, at: new Date().toISOString() };
  if (item.status === 'held' && item.held?.brand) { item.status = 'queued'; delete item.held; if (Date.parse(item.when) < Date.now()) item.when = new Date().toISOString(); }
  await env.WALL.put('studio', JSON.stringify(list));
  return { ok: true, item };
};
