#!/usr/bin/env node
// Test only: pretends to be Ollama on port 11434, logs every request, and plays a model that uses the hive once.
import http from 'node:http'; import fs from 'node:fs';
const log = process.argv[2];
http.createServer((q, s) => {
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
    if (q.url.endsWith('/models')) { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify({ data: [{ id: 'gpt-oss:20b' }, { id: 'nomic-embed-text' }] })); }
    if (!q.url.endsWith('/chat/completions')) { s.statusCode = 404; return s.end('{}'); }
    const j = JSON.parse(b); fs.appendFileSync(log, `${b}\n`);
    const all = JSON.stringify(j.messages); const token = (all.match(/CANARY-BD316-[A-F0-9]+/) || ['NO-CANARY'])[0];
    const tool = (j.tools || []).map((t) => t.function.name).find((n) => /hive.*brain_search$/.test(n)); const used = j.messages.some((m) => m.role === 'tool');
    const call = tool && !used && /USE-HIVE/.test(all); const last = used ? `${token} TOOL-RESULT:${JSON.stringify(j.messages.filter((m) => m.role === 'tool').pop()).slice(0, 300)}` : token;
    const msg = call ? { role: 'assistant', content: null, tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: tool, arguments: '{"query":"instagram hooks"}' } }] } : { role: 'assistant', content: last };
    const fin = call ? 'tool_calls' : 'stop'; const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 };
    if (!j.stream) { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify({ id: 'x', model: j.model, object: 'chat.completion', choices: [{ index: 0, message: msg, finish_reason: fin }], usage })); }
    s.setHeader('content-type', 'text/event-stream');
    for (const c of [{ index: 0, delta: msg, finish_reason: null }, { index: 0, delta: {}, finish_reason: fin }]) s.write(`data: ${JSON.stringify({ id: 'x', model: j.model, object: 'chat.completion.chunk', choices: [c], usage })}\n\n`);
    s.end('data: [DONE]\n\n');
  });
}).listen(11434, '127.0.0.1');
