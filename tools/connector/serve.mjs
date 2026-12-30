// Local test server: node tools/connector/serve.mjs 8931
import { createServer } from 'node:http';
import { handle } from './connector.js';
createServer(async (q, s) => {
  const c = []; for await (const x of q) c.push(x);
  const r = await handle(new Request('http://x' + q.url, { method: q.method, headers: q.headers, body: q.method === 'POST' ? Buffer.concat(c) : undefined }));
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(+process.argv[2] || 8931, '127.0.0.1');
