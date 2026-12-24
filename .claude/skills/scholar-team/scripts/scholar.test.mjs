import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assess, rank } from './opps.mjs';
import { check, exitCode, judge } from './cite.mjs';

const base = { id: 'x', name: 'X', url: 'https://x', funding: 'salary', mode: 'remote', deadline: '2027-01-15', contactFirst: false, confirmed: true };
const at = '2027-01-01';

test('deadline day is still open, day after is closed', () => {
  assert.equal(assess(base, '2027-01-15').status, 'now');
  assert.equal(assess(base, '2027-01-16').status, 'closed');
});
test('14 days is enough, 13 is tight; contact-first needs 45', () => {
  assert.deepEqual(assess(base, at).flags, []);
  assert.match(assess(base, '2027-01-02').flags[0], /tight: 13/);
  assert.match(assess({ ...base, contactFirst: true }, at).flags[0], /45 advised/);
});
test('fee places are rejected, unknown funding is flagged', () => {
  assert.equal(assess({ ...base, funding: 'fee' }, at).status, 'reject');
  assert.ok(assess({ ...base, funding: 'unknown' }, at).flags.includes('funding not checked'));
});
test('bad data throws', () => {
  assert.throws(() => assess({ ...base, deadline: '2027-02-30' }, at), /Bad date/);
  assert.throws(() => assess({ ...base, mode: 'moon' }, at), /Bad mode/);
  assert.throws(() => assess({ ...base, url: '' }, at), /Missing url/);
});
test('ranking: open by date, then undated, then closed', () => {
  const r = rank([{ ...base, id: 'closed', deadline: '2026-01-01' }, { ...base, id: 'none', deadline: null }, { ...base, id: 'none2', deadline: null, mode: 'onsite' }, base], at);
  assert.deepEqual(r.map((x) => x.id), ['x', 'none', 'none2', 'closed']);
});
test('shipped list is valid', () => {
  const { items } = JSON.parse(readFileSync(new URL('../opportunities.json', import.meta.url)));
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  assert.equal(rank(items, '2026-12-24')[0].id, 'mf-oslo');
});

const hit = { title: ['Admitting Bias in Doctoral Programs'], author: [{ family: 'Rivera' }], issued: { 'date-parts': [[2018]] }, DOI: '10/x' };
test('real reference is found, with diacritics', () => {
  assert.equal(judge('Rivera (2018). Admitting bias in doctoral programs. Contexts', [hit]).status, 'FOUND');
  assert.equal(judge('Hancean 2017 Structura retelelor stiintifice', [{ title: ['Structura rețelelor științifice'], author: [{ family: 'Hâncean' }], issued: { 'date-parts': [[2017]] } }]).status, 'FOUND');
});
test('wrong year or author is a mismatch', () => {
  assert.match(judge('Rivera 1999 Admitting bias in doctoral programs', [hit]).why, /year is 2018/);
  assert.match(judge('Smith 2018 Admitting bias in doctoral programs', [hit]).why, /author differs/);
});
test('invented reference and short chance titles are not found', () => {
  assert.equal(judge('Popescu 2021 Invisible gates of excellence', [hit]).status, 'NOT FOUND');
  assert.equal(judge('Popescu 2021 Religion and pain', [{ title: ['Religion'], issued: {} }]).status, 'NOT FOUND');
  assert.equal(judge('x', []).status, 'NOT FOUND');
});
test('shortened title of a real article is partial, not missing', () => {
  const long = { title: ['‘I Just Filled Out a Form’ Experiences of Doctoral Students with Disabilities, Long-Term Health Conditions and/or Additional Study Needs'], author: [{ family: 'O’Connor' }], issued: { 'date-parts': [[2024]] }, DOI: '10.16993/sjdr.1104' };
  const ref = "'I Just Filled Out a Form' Experiences of Doctoral Students with Disabilities";
  assert.equal(judge(`O'Connor 2024 ${ref}`, [long]).status, 'PARTIAL');
  assert.equal(judge(`Popescu 2024 ${ref}`, [long]).status, 'NOT FOUND');
  assert.equal(exitCode([{ status: 'PARTIAL' }]), 1);
});
test('network trouble is an error, never found', async () => {
  const bad = await check('x', async () => { throw new Error('down'); });
  assert.equal(bad.status, 'ERROR');
  assert.equal((await check('x', async () => ({ ok: false, status: 429 }), 0)).why, 'HTTP 429');
  let n = 0;
  const busyOnce = async () => (n++ ? { ok: true, status: 200, json: async () => ({ message: { items: [hit] } }) } : { ok: false, status: 429 });
  assert.equal((await check('Rivera 2018 Admitting bias in doctoral programs', busyOnce, 0)).status, 'FOUND');
  assert.equal(exitCode([bad, { status: 'FOUND' }]), 2);
  assert.equal(exitCode([{ status: 'MISMATCH' }]), 1);
  assert.equal(exitCode([{ status: 'FOUND' }]), 0);
});
