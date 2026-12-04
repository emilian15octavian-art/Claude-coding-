// 🔟 Hive Command API: one router for the 10/10 hive modules, called from worker/fans.js AFTER the admin gate
// (adminGate in wall.js), so every route here needs the admin key. Shapes are documented at the top of each module.
//   GET  /api/fans/admin/tenten   10/10 scorecard + Before → After log          (worker/tenten.js)
//   POST /api/fans/admin/tenten   { audit } store a real-browser audit result   (worker/tenten.js)
//   GET  /api/fans/admin/senses   See / Hear / Feel from real data               (worker/senses.js)
//   GET  /api/fans/admin/brand    signature config, hash, unsigned media         (worker/brand.js)
//   POST /api/fans/admin/brand    { id, sig, media? } stamp a signed item        (worker/brand.js)
//   GET  /api/fans/admin/hunter   reference watch list + filed findings          (worker/hunter.js)
//   GET  /api/fans/admin/merch    merch forecast from real signals               (worker/merch.js)
// Returns { status, body }; fans.js turns it into a JSON response.
export const hiveCommand = async (env, pathname, method, body = {}) => {
  const ok = (b) => ({ status: 200, body: b }), bad = (e, s = 400) => ({ status: s, body: { error: String(e?.message || e).slice(0, 240) } });
  const route = pathname.replace('/api/fans/admin/', '');
  if (!['GET', 'POST'].includes(method)) return bad('Use GET (or POST where documented)', 405);
  try {
    if (route === 'tenten') {
      const m = await import('./tenten.js');
      if (method === 'POST') return ok(await m.storeAudit(env, body?.audit));
      return ok(await m.tentenState(env));
    }
    if (route === 'senses') return ok(await (await import('./senses.js')).senses(env));
    if (route === 'brand') {
      const m = await import('./brand.js');
      if (method === 'POST') return ok(await m.brandStamp(env, body));
      return ok(await m.brandState(env));
    }
    if (route === 'hunter') return ok(await (await import('./hunter.js')).hunterState(env));
    if (route === 'merch') return ok(await (await import('./merch.js')).merchBoard(env));
  } catch (e) { return bad(e); }
  return bad('Unknown Hive Command route', 404);
};
