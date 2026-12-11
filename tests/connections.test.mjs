// 🔌 Connections hub (public/admin/connections.js): honest per-platform state from the hive's health report and the
// Studio queue; a Metricool hand-off never counts as a post; the OAuth source (HC-1) wins once deployed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORMS, lastResults, rowState } from '../public/admin/connections.js';
const P = (id) => PLATFORMS.find((p) => p.id === id);

test('platform list covers every network the band posts to', () => {
  assert.deepEqual(PLATFORMS.map((p) => p.id), ['instagram', 'facebook', 'tiktok', 'youtube', 'threads', 'bluesky', 'x']);
});

test('lastResults: newest attempt wins, Metricool "scheduled" is not proof', () => {
  const list = [
    { when: '2026-12-09T10:00:00Z', results: { youtube: { ok: true, at: '2026-12-09T10:01:00Z', metricool: { status: 'scheduled' } }, instagram: { ok: false, error: 'timeout', at: '2026-12-09T10:01:00Z' } } },
    { when: '2026-12-10T10:00:00Z', results: { instagram: { ok: true, at: '2026-12-10T10:01:00Z' } } },
  ];
  const l = lastResults(list);
  assert.equal(l.instagram.ok, true);
  assert.equal(l.youtube.ok, false); assert.equal(l.youtube.viaMetricool, true);
  assert.deepEqual(lastResults(), {});
});

test('rowState from the health report (before the hive connectors exist)', () => {
  const health = { instagram: { ok: true, who: 'via Composio' }, threads: { ok: false, error: 'Invalid OAuth access token', fix: 'paste a new TH key' } };
  assert.equal(rowState(P('instagram'), { health, last: {} }).state, 'ok');
  const th = rowState(P('threads'), { health, last: {} });
  assert.equal(th.state, 'fix'); assert.match(th.error, /Invalid OAuth/); assert.match(th.detail, /TH key/);
  const tk = rowState(P('tiktok'), { health, last: { tiktok: { ok: false, viaMetricool: true } } });
  assert.equal(tk.state, 'off'); assert.match(tk.detail, /Metricool/); assert.equal(tk.canConnect, false);
  assert.equal(rowState(P('x'), { health: {}, last: {} }).state, 'off');
  assert.equal(rowState(P('facebook'), { health: { facebook: { ok: true } }, last: { facebook: { ok: false, error: 'boom' } } }).state, 'fix');
});

test('rowState from the hive OAuth status (HC-1 contract) wins', () => {
  const oauth = [{ id: 'tiktok', connected: true, handle: 'emilian8one', audit: 'inbox', lastPost: { ok: true } }, { id: 'youtube', connected: false, configured: false }];
  const tk = rowState(P('tiktok'), { oauth, health: {}, last: {} });
  assert.equal(tk.state, 'ok'); assert.equal(tk.who, '@emilian8one'); assert.match(tk.detail, /inbox/); assert.equal(tk.canConnect, true);
  const yt = rowState(P('youtube'), { oauth, health: {}, last: {} });
  assert.equal(yt.state, 'off'); assert.match(yt.detail, /App keys missing/); assert.equal(yt.canConnect, false);
  assert.equal(rowState(P('tiktok'), { oauth: [{ id: 'tiktok', connected: true, lastPost: { ok: false, error: 'unaudited' } }] }).state, 'fix');
});
