// Read-only MCP server for the band's public work (streamable HTTP, no sessions, no sign-in, no storage).
// Two tools: search_band, open_page. Runs in a Cloudflare Worker: `export default { fetch: (r) => handle(r) }`.
import items from './items.json' with { type: 'json' };
const ro = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
export const TOOLS = [
  { name: 'search_band', title: 'Search Bleeding Debts 316', annotations: ro, description: 'Find songs, lyrics, videos, guides, comic episodes, shows, merch or press facts of Bleeding Debts 316, a Christian metal duo from Romania. Give a few words or a feeling. Returns up to 5 matches with a name, one line and a link.', inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'A few words, a question or a feeling', maxLength: 200 } }, required: ['query'] } },
  { name: 'open_page', title: 'Open one page', annotations: ro, description: 'Read one Bleeding Debts 316 page in full, such as the lyrics of a song. Use an id returned by search_band.', inputSchema: { type: 'object', properties: { id: { type: 'string', description: 'The id from search_band', maxLength: 120 } }, required: ['id'] } },
];
const STOP = new Set('a an and are about band bleeding debts 316 bd316 by can do does for from give have i in is it me my of on or show some something tell the their them they this to what when where which who with you your find that would like'.split(' '));
const SAME = { concert: 'shows', concerts: 'shows', gig: 'shows', gigs: 'shows', tour: 'shows', live: 'shows', tshirt: 'shop', merch: 'shop', buy: 'shop', shirt: 'shop', book: 'contact', booking: 'contact', epk: 'press', interview: 'press', members: 'about', censorship: 'silence', first: 'start', start: 'guides', religious: 'christian', god: 'faith', believe: 'faith' };
const words = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
const index = items.map((it) => ({ it, name: words(`${it.id} ${it.name}`), line: words(it.line), text: words(it.text) }));
const near = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b) || b.startsWith(a)));
export function search(q) {
  const ask = [...new Set(words(q).flatMap((w) => (SAME[w] ? [w, SAME[w]] : [w])))];
  return index.map((d) => ({ it: d.it, n: ask.reduce((n, w) => n + (d.name.some((x) => near(x, w)) ? 6 : 0) + (d.line.some((x) => near(x, w)) ? 3 : 0) + Math.min(d.text.filter((x) => near(x, w)).length, 3) * 0.7, 0) }))
    .filter((d) => d.n > 0).sort((a, b) => b.n - a.n).slice(0, 5).map(({ it: { id, name, line, link } }) => ({ id, name, line, link }));
}
const text = (t, isError) => ({ content: [{ type: 'text', text: t }], ...(isError && { isError }) });
function call(name, a = {}) {
  if (name === 'search_band') {
    if (typeof a.query !== 'string' || !a.query.trim()) return text('Give a few words to search for.', true);
    const r = search(a.query.slice(0, 200));
    return text(r.length ? JSON.stringify(r, null, 1) : 'Nothing found. Try "songs", "lyrics", "doubt" or "shows".');
  }
  if (name === 'open_page') {
    const it = items.find((x) => x.id === a.id);
    return it ? text(`${it.name}\n${it.link}\n\n${it.text}`) : text('No page with that id. Use search_band first.', true);
  }
}
const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, accept, mcp-protocol-version, mcp-session-id', 'access-control-allow-methods': 'POST, OPTIONS' };
export async function handle(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
  if (req.method !== 'POST') return new Response('This is a connector for Claude. Add this address in Settings, Connectors.', { status: 405, headers: { ...H, allow: 'POST, OPTIONS' } });
  const send = (o, status = 200) => Response.json({ jsonrpc: '2.0', ...o }, { status, headers: H });
  const raw = await req.text(); let m;
  if (raw.length > 20000) return send({ id: null, error: { code: -32600, message: 'Too large' } }, 413);
  try { m = JSON.parse(raw); } catch { return send({ id: null, error: { code: -32700, message: 'Not JSON' } }, 400); }
  if (!m || Array.isArray(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return send({ id: null, error: { code: -32600, message: 'Not a valid request' } }, 400);
  if (m.id === undefined) return new Response(null, { status: 202, headers: H });
  const { id, method, params = {} } = m;
  if (method === 'initialize') return send({ id, result: { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'bleeding-debts-316', title: 'Bleeding Debts 316', version: '1.0.0' } } });
  if (method === 'ping') return send({ id, result: {} });
  if (method === 'tools/list') return send({ id, result: { tools: TOOLS } });
  if (method === 'tools/call') { const r = call(params?.name, params?.arguments ?? {}); return r ? send({ id, result: r }) : send({ id, error: { code: -32602, message: 'No such tool' } }); }
  return send({ id, error: { code: -32601, message: 'Unknown method' } });
}
