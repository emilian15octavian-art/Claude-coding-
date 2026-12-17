// Review panel (awesome-llm-apps "LLM Panel" pattern): independent round 1, anonymous rebuttals, contested first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runPanel, CRITICS, editSummary } from '../public/cut/panel.js';
import { newProject } from '../public/cut/timeline.js';

const proj = () => { const p = newProject({ aspect: '9:16' }); p.media.m = { id: 'm', kind: 'video', duration: 20, name: 'a.mp4' };
  p.video.push({ id: 'c1', media: 'm', kind: 'video', in: 0, out: 6, speed: 1 }, { id: 'c2', media: 'm', kind: 'video', in: 6, out: 12, speed: 1 }); p.caption = 'New song out now'; return p; };

test('offline panel: every critic reviews, shared findings are agreed', async () => {
  const issues = [{ id: 'dark', area: 'colour', name: 'Exposure', msg: 'clip 2 is dark', sev: 'warn' }];
  const r = await runPanel(proj(), issues, null);
  assert.equal(r.ai, false);
  assert.ok(r.findings.some((f) => f.by === 'hook' && /hook/i.test(f.text)), 'hook critic sees the missing hook');
  assert.ok(r.findings.some((f) => f.by === 'brand' && /bleedingdebts316\.com/.test(f.text)));
  assert.ok(r.findings.some((f) => /Exposure/.test(f.text)));
  assert.equal(editSummary(proj()).firstCut, 6);
});

test('AI panel: round 1 is independent, rebuttals are anonymous, contested findings come first', async () => {
  const calls = [];
  const ask = async (sys, user) => {
    calls.push({ sys, user });
    const u = JSON.parse(user);
    if (!u.findings) { // round 1: the brief never contains another critic's text
      const who = CRITICS.find((c) => sys.startsWith(c.brief)).id;
      return { findings: [{ text: `${who} says: issue`, sev: 'warn' }] };
    }
    // round 2: refs are F1..Fn, with no critic names inside
    assert.ok(u.findings.every((f) => /^F\d+$/.test(f.ref) && !/Hook critic|Visual critic/.test(f.text.split(' says')[1] || '')));
    const hookF = u.findings.find((f) => f.text.startsWith('hook says'));
    if (sys.startsWith(CRITICS[1].brief) && hookF) return { positions: [{ ref: hookF.ref, label: 'REJECT', note: 'the opener moves' }] };
    if (sys.startsWith(CRITICS[4].brief) && hookF) return { positions: [{ ref: hookF.ref, label: 'UPHOLD' }, { ref: 'new', label: 'MISSED', note: 'text too small on a phone' }] };
    return { positions: [] };
  };
  const r = await runPanel(proj(), [], ask, { seed: 3 });
  assert.equal(r.ai, true);
  const r1 = calls.filter((c) => !JSON.parse(c.user).findings);
  assert.equal(r1.length, CRITICS.length);
  for (const c of r1) assert.ok(!/says: issue/.test(c.user), 'round 1 saw nobody else');
  assert.equal(r.findings[0].by, 'hook'); assert.equal(r.findings[0].status, 'contested');
  assert.ok(r.findings.some((f) => /too small/.test(f.text)), 'a MISSED point becomes a new finding');
});
