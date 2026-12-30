// A small model answers here, on this machine: no key, no internet, no cost. argv: node_modules folder, model file
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
const p = `${process.argv[2]}/node-llama-cpp/`, j = JSON.parse(readFileSync(`${p}package.json`));
const { getLlama, LlamaChatSession } = await import(pathToFileURL(p + (j.main || 'dist/index.js')).href);
const l = await getLlama({ gpu: false, build: 'never', logLevel: 'error' }), m = await l.loadModel({ modelPath: process.argv[3] });
const s = new LlamaChatSession({ contextSequence: (await m.createContext({ contextSize: 512 })).getSequence() });
const a = await s.prompt('What is the capital of France? One word.', { maxTokens: 10, temperature: 0 });
console.log(a); process.exit(/paris/i.test(a) ? 0 : 1);
