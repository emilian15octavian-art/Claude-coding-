import test from 'node:test';
import assert from 'node:assert/strict';
import { brandText, cleanTags, getBrand, logoKey, BD316 } from '../public/cut/brand.js';

const ana = { mode: 'custom', name: 'Ana Pop', site: 'anapop.com', tags: ['#pop'], about: 'indie pop singer from Cluj', logo: '' };
const none = { mode: 'none', name: '', site: '', tags: ['#newmusic'], about: '', logo: '' };

test('without a saved kit the studio uses the BD316 defaults', () => {
  const b = getBrand();
  assert.equal(b.mode, 'bd316'); assert.equal(b.site, BD316.site); assert.ok(b.logo);
});

test('BD316 text stays as it is in BD316 mode', () => {
  assert.equal(brandText('A FILM BY BLEEDING DEBTS 316', { ...BD316 }), 'A FILM BY BLEEDING DEBTS 316');
});

test('own artist: band words become the artist, site line becomes their link', () => {
  assert.equal(brandText('A FILM BY BLEEDING DEBTS 316', ana), 'A FILM BY ANA POP');
  assert.equal(brandText('BLEEDING DEBTS 316', ana), 'ANA POP');
  assert.equal(brandText('bleedingdebts316 · new single out now · link in bio', ana), 'anapop.com · new single out now · link in bio');
  assert.equal(brandText('Follow #bleedingdebts316', ana), 'Follow #anapop');
  assert.equal(brandText('Romanian Christian metal. Made after day jobs.', ana), 'indie pop singer from Cluj. Made after day jobs.');
});

test('no brand: no band name, no link, never an empty title', () => {
  assert.equal(brandText('A FILM BY BLEEDING DEBTS 316', none), 'A FILM');
  assert.equal(brandText('bleedingdebts316 · new single out now · link in bio', none), 'new single out now · link in bio');
  assert.equal(brandText('BLEEDING DEBTS 316', none), 'NEW MUSIC');
  assert.ok(!/bleeding|bd316/i.test(brandText('Bleeding Debts 316 · BD316', none)));
});

test('hashtags are cleaned, deduplicated and capped', () => {
  assert.deepEqual(cleanTags('#pop pop, indie ##rock !!'), ['#pop', '#indie', '#rock']);
  assert.equal(cleanTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 12);
});

test('logo stickers: built-in key, or a key per custom logo', () => {
  assert.equal(logoKey({ kind: 'logo' }), 'logo');
  assert.notEqual(logoKey({ src: 'data:image/png;base64,AAA' }), logoKey({ src: 'data:image/png;base64,BBB' }));
});
