import { cfg } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { loadStyle, style } = await import('../src/style.js');
const { specPrompt, recentFingerprints } = await import('../src/brain.js');
const { Job, ledger } = await import('../src/lib.js');
const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json', channel: { tz_offset: '+05:30', pillars: { 1: { name: 'AI', keywords: ['ai'] } } } });
await loadStyle(c);

test('a style hook gets the fingerprints of the last videos of the same track (oldest first, deleted ones skipped) and its text joins the writer prompt', () => {
  const S = style(); const seen = [];
  S.mod = { ...S.mod, promptExtra: (x) => { seen.push(x); return `RECENT: ${x.history.map((h) => h.hud).join(',')}`; } };
  for (const [i, hud] of ['a', 'b', 'c'].entries()) ledger.add({ date: `2031-01-0${i + 1}`, track: 'shorts', title: `t${i}`, fp: { hud } });
  ledger.add({ date: '2031-01-04', track: 'shorts', title: 'gone', fp: { hud: 'x' }, deleted: true });
  ledger.add({ date: '2031-01-05', track: 'reels', title: 'other track', fp: { hud: 'r' } });
  ledger.add({ date: '2031-01-06', track: 'shorts', title: 'no fingerprint' });
  const j = new Job(c, '2031-02-01'); j.set({ track: 'shorts', idea: 'how dns works' });
  assert.deepEqual(recentFingerprints(c, j).map((h) => h.hud), ['a', 'b', 'c']);
  assert.match(specPrompt(c, j), /RECENT: a,b,c/);
  assert.equal(seen[0].track, 'shorts'); assert.equal(seen[0].idea, 'how dns works'); assert.equal(typeof seen[0].seed, 'string');
});

test('a style without the hooks, or whose hook throws, leaves the prompt unchanged', () => {
  const S = style(); S.mod = { ...S.mod, promptExtra: () => { throw new Error('boom'); } };
  const j = new Job(c, '2031-02-02'); j.set({ track: 'shorts', idea: 'how dns works' });
  assert.doesNotMatch(specPrompt(c, j), /boom|RECENT/);
});
