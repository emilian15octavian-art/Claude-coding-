import test from 'node:test';
import assert from 'node:assert/strict';
import { deadline } from './deadlines.mjs';
const last = (r, s) => deadline(r, s, '2026-01-01').lastDay;
test('withdrawal is 14 days, plus 12 months when not informed', () => {
  assert.equal(last('eu-withdrawal', '2026-01-10'), '2026-01-24');
  assert.equal(last('eu-withdrawal-not-informed', '2026-01-10'), '2027-01-24');
});
test('month arithmetic clamps to month end', () => {
  assert.equal(last('gdpr-access-reply', '2026-01-31'), '2026-02-28');
  assert.equal(last('psd2-unauthorised', '2026-01-31'), '2027-02-28');
});
test('days left and safe day', () => {
  const d = deadline('visa-120', '2026-01-01', '2026-04-30');
  assert.deepEqual([d.lastDay, d.safeDay, d.daysLeft], ['2026-05-01', '2026-04-24', 1]);
});
test('bad input is rejected', () => {
  assert.throws(() => deadline('visa-120', '2026-02-30'));
  assert.throws(() => deadline('toString', '2026-01-01'));
});
