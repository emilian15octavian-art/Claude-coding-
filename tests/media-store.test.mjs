// Pure helpers of the hive gallery tray (public/admin/media-store.mjs): kinds, duration badges, filter pills,
// numbered tap-order selection and the cache size limit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, fmtDur, aspectFit, filterItems, nextPick, evictList, PILLS, MAX_ITEMS } from '../public/admin/media-store.mjs';

test('kindOf: MIME first, extension as fallback (shared files often have no type)', () => {
  assert.equal(kindOf('video/quicktime', 'a.mov'), 'video');
  assert.equal(kindOf('image/heic', 'x'), 'image');
  assert.equal(kindOf('', 'take.M4A'), 'audio');
  assert.equal(kindOf('application/octet-stream', 'clip.mp4'), 'video');
  assert.equal(kindOf('application/pdf', 'doc.pdf'), 'other');
  assert.equal(kindOf(), 'other');
});

test('fmtDur: CapCut-style badges', () => {
  assert.equal(fmtDur(15), '0:15');
  assert.equal(fmtDur(2.4), '0:02');
  assert.equal(fmtDur(59.6), '1:00');
  assert.equal(fmtDur(754), '12:34');
  assert.equal(fmtDur(3725), '1:02:05');
  assert.equal(fmtDur(NaN), ''); assert.equal(fmtDur(-1), ''); assert.equal(fmtDur(Infinity), '');
});

const items = [
  { id: 1, kind: 'image', source: 'gallery', added: 10 },
  { id: 2, kind: 'video', source: 'share', added: 30 },
  { id: 3, kind: 'audio', source: 'gallery', added: 20 },
  { id: 4, kind: 'video', source: 'hive', added: 40, saved: true },
  { id: 5, kind: 'image', source: 'hive', added: 5, saved: true },
];
const ids = (l) => l.map((x) => x.id);

test('filterItems: the five pills, newest first, and the editor accept', () => {
  assert.deepEqual(PILLS.map((p) => p.id), ['gallery', 'recent', 'video', 'image', 'saved']);
  assert.deepEqual(ids(filterItems(items, 'recent')), [4, 2, 1, 5]);
  assert.deepEqual(ids(filterItems(items, 'gallery')), [2, 1]);
  assert.deepEqual(ids(filterItems(items, 'video')), [4, 2]);
  assert.deepEqual(ids(filterItems(items, 'image')), [1, 5]);
  assert.deepEqual(ids(filterItems(items, 'saved')), [4, 5]);
  assert.deepEqual(ids(filterItems(items, 'saved', 'audio')), [3]);
  assert.deepEqual(ids(filterItems(items, 'recent', 'audio')), [3]);
  assert.deepEqual(ids(filterItems(items, 'recent', 'video')), [4, 2]);
});

test('nextPick: numbered tap order, untap renumbers, max respected, single swaps', () => {
  let o = [];
  o = nextPick(o, 7); o = nextPick(o, 3); o = nextPick(o, 9);
  assert.deepEqual(o, [7, 3, 9]);
  assert.deepEqual(nextPick(o, 3), [7, 9]);
  assert.deepEqual(nextPick([1, 2], 3, 2), [1, 2]);
  assert.deepEqual(nextPick([1], 2, 1), [2]);
  assert.deepEqual(nextPick([1], 1, 1), []);
});

test('evictList: oldest unsaved go first, saved never', () => {
  const many = Array.from({ length: MAX_ITEMS + 3 }, (_, i) => ({ id: i + 1, added: i, saved: i === 0 }));
  assert.deepEqual(evictList(many), [2, 3, 4]);
  assert.deepEqual(evictList(many.slice(0, 10)), []);
  assert.deepEqual(evictList([{ id: 1, added: 1, saved: true }, { id: 2, added: 2, saved: true }], 1), []);
});

test('aspectFit: how much a 9:16 reel crops (phone video fits, landscape loses the sides)', () => {
  assert.deepEqual(aspectFit(1080, 1920), { fit: 'fits', cut: 0, side: '' });
  assert.deepEqual(aspectFit(1920, 1080), { fit: 'crop', cut: 68, side: 'sides' });
  assert.deepEqual(aspectFit(1080, 1080), { fit: 'crop', cut: 44, side: 'sides' });
  assert.deepEqual(aspectFit(1080, 2400), { fit: 'crop', cut: 20, side: 'top-bottom' });
  assert.equal(aspectFit(1080, 1350, '4:5').fit, 'fits');
  assert.equal(aspectFit(0, 100), null);
  assert.equal(aspectFit(undefined, undefined), null);
});
