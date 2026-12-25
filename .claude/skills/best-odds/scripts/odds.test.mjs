import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate, update, score } from './odds.mjs';
const o = (name, p, x = {}) => ({ name, p: [p, p, p], gain: 100, basis: 'data: test', ...x });
const near = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
test('chance and average match the exact answer', () => {
  const r = simulate({ maxLoss: 50, options: [o('a', 0.3, { cost: 10, lossIfFail: 20 })] }).table[0];
  near(r.chance, 0.3); near(r.average, 0.3 * 100 - 0.7 * 20 - 10, 2);
});
test('independent routes add up, linked routes do not', () => {
  const options = [o('a', 0.3), o('b', 0.3)];
  near(simulate({ maxLoss: 0, link: 0, options }).chanceAtLeastOne, 0.51);
  near(simulate({ maxLoss: 0, link: 1, options }).chanceAtLeastOne, 0.3);
});
test('unaffordable option is blocked even with a great average', () => {
  const r = simulate({ maxLoss: 50, options: [o('safe', 0.5), o('bet', 0.9, { gain: 1e5, lossIfFail: 500 })] });
  assert.equal(r.table[0].name, 'safe'); assert.match(r.table[1].verdict, /BLOCKED/); near(r.chanceAtLeastOne, 0.5);
});
test('losing option is skipped', () => assert.match(simulate({ maxLoss: 50, options: [o('x', 0.1, { cost: 20 })] }).table[0].verdict, /SKIP/));
test('range of p averages correctly', () => near(simulate({ maxLoss: 0, options: [{ ...o('t', 0), p: [0.1, 0.2, 0.6] }] }).table[0].chance, 0.3));
test('bad input is refused', () => {
  assert.throws(() => simulate({ options: [o('a', 0.3)] }), /maxLoss/);
  assert.throws(() => simulate({ maxLoss: 0, options: [{ ...o('a', 0.3), basis: '' }] }), /basis/);
  assert.throws(() => simulate({ maxLoss: 0, options: [{ ...o('a', 0.3), p: [0.5, 0.2, 0.9] }] }), /p must be/);
});
test('update and score', () => { assert.equal(update(1, 1, 0, 8), 0.1); assert.deepEqual(score([{ p: 1, happened: 1 }, { p: 0, happened: 0 }]), { n: 2, brier: 0, baseRateBrier: 0.25 }); });
