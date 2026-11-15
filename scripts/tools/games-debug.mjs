// Calls the games scoreboard worker code with simulated storage and prints the answer.
import path from 'node:path';
import { makeEnv } from '../checks/mock-cf.mjs';
const { games } = await import(path.resolve('worker/games.js'));
const env = makeEnv();
const r = await games(new Request('https://x/api/games', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.1.1.1' }, body: JSON.stringify({ game: 'runner', name: 'RiffMonkey', score: 1500, seconds: 40 }) }), env);
console.log(r.status, await r.text());
