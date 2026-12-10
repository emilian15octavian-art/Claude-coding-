// Admin menu (public/admin/menu-core.mjs): every real section lands in a category, and keyword search finds tools by
// title, by plain-word aliases ("lyrics", "upload", "token") and by body text, all words required, best match first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES, categoryOf, aliasesOf, search } from '../public/admin/menu-core.mjs';

const html = fs.readFileSync(new URL('../public/admin/index.html', import.meta.url), 'utf8');
const sections = [...html.matchAll(/<h2(?: id="([^"]+)")?>([^<]+)<\/h2>/g)].map((m, i) => ({ id: m[1] || `sec-${i}`, title: m[2].replace(/&amp;/g, '&').trim() }));

test('every admin section has a category and search words', () => {
  assert.ok(sections.length >= 25, `${sections.length} sections`);
  const ids = CATEGORIES.map((c) => c.id);
  for (const s of sections) {
    assert.ok(ids.includes(categoryOf(s.id, s.title)), s.title);
    assert.ok(aliasesOf(s.id, s.title).length > 5, `no aliases for "${s.title}"`);
  }
  for (const c of ids) assert.ok(sections.some((s) => categoryOf(s.id, s.title) === c), `category ${c} is empty`);
  assert.equal(categoryOf('reel', '🎬 Hook Reel studio'), 'create');
  assert.equal(categoryOf('keys', '🔑 Connections and keys'), 'settings');
  assert.equal(categoryOf('newpost', 'New post'), 'publish');
  assert.equal(categoryOf('x', 'Something new'), 'hive');
  assert.equal(aliasesOf('x', 'Something new'), '');
});

const items = sections.map((s) => ({ id: s.id, title: s.title, aliases: aliasesOf(s.id, s.title), text: '' }));
test('search: aliases, all words, accents and case', () => {
  assert.equal(search('lyrics', items)[0] !== undefined, true);
  assert.ok(search('lyrics', items).includes('reel'));
  assert.ok(search('upload', items).includes('gallery'));
  assert.ok(search('TOKEN', items).includes('keys'));
  assert.ok(search('capcut templates', items).includes('templates'));
  assert.ok(!search('capcut templates', items).includes('lab'));
  assert.deepEqual(search('zzzz', items), []);
  assert.equal(search('', items).length, items.length);
  assert.ok(search('cólour', items).includes('lab'));
  assert.ok(search('vir', items).includes('templates'), 'prefix match');
});

test('search: title/alias hits rank above body text', () => {
  const r = search('reel', [{ id: 'a', title: 'Other', aliases: '', text: 'a reel mention' }, { id: 'b', title: 'Hook Reel studio', aliases: '', text: '' }]);
  assert.deepEqual(r, ['b', 'a']);
});
