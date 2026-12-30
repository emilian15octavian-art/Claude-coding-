// Partial loading ("Range") for video and sound. Cloudflare's static files always answer 200 with the whole file,
// and Safari on iPhone, iPad and Mac wants 206 before it plays a video. Paths: wrangler.jsonc → run_worker_first.
export async function media(request, env) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '');
  const headers = new Headers(request.headers); headers.delete('Range');
  if (range) for (const h of ['If-None-Match', 'If-Modified-Since']) headers.delete(h);
  const res = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers }));
  if (!res.ok || !/^(video|audio)\//.test(res.headers.get('Content-Type') ?? '')) return res;
  const out = new Headers(res.headers); out.set('Accept-Ranges', 'bytes');
  const etag = res.headers.get('ETag'), ifRange = request.headers.get('If-Range');
  if (!range || (!range[1] && !range[2]) || request.method !== 'GET' || (ifRange && ifRange !== etag)) return new Response(res.body, { status: res.status, headers: out });
  // the length normally comes with the file; without it the file has to be loaded once to count it
  let body = res.body, size = Number(res.headers.get('Content-Length'));
  if (!size) { const all = await res.arrayBuffer(); size = all.byteLength; body = new Response(all).body; }
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  out.delete('Content-Length');
  if (start > end || start >= size) { await body?.cancel(); out.set('Content-Range', `bytes */${size}`); return new Response(null, { status: 416, headers: out }); }
  out.set('Content-Range', `bytes ${start}-${end}/${size}`); out.set('Content-Length', String(end - start + 1));
  return new Response(start === 0 && end === size - 1 ? body : cut(body, start, end), { status: 206, headers: out });
}

// Passes on only bytes start..end while the file streams by: never the whole video in memory (free plan: 10 ms per request).
function cut(body, start, end) {
  const { readable, writable } = globalThis.FixedLengthStream ? new globalThis.FixedLengthStream(end - start + 1) : new TransformStream();
  const reader = body.getReader(), writer = writable.getWriter();
  (async () => {
    for (let at = 0; at <= end;) {
      const { done, value } = await reader.read(); if (done) break;
      const from = Math.max(0, start - at), to = Math.min(value.length, end + 1 - at);
      if (from < to) await writer.write(value.subarray(from, to));
      at += value.length;
    }
    await writer.close(); await reader.cancel();
  })().catch((e) => { reader.cancel().catch(() => {}); writer.abort(e).catch(() => {}); }); // the visitor left or skipped ahead
  return readable;
}
