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
  const body = await res.arrayBuffer(), size = body.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  out.delete('Content-Length');
  if (start > end || start >= size) { out.set('Content-Range', `bytes */${size}`); return new Response(null, { status: 416, headers: out }); }
  out.set('Content-Range', `bytes ${start}-${end}/${size}`);
  return new Response(body.slice(start, end + 1), { status: 206, headers: out });
}
