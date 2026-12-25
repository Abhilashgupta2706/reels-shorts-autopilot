import { cfg, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { loadStyle } = await import('../src/style.js');
const { writeSpec } = await import('../src/brain.js');
const { Job } = await import('../src/lib.js');
const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json', brain: { order: ['stock'], manual: { inbox: 'inbox' } }, channel: { tz_offset: '+05:30', pillars: { 1: { name: 'AI', keywords: ['ai'] } } } });
await loadStyle(c);
const good = (t) => ({ title: `Video about ${t} for you`, pillar: 1, description: `A short plain description of ${t} that is long enough to pass.`, tags: ['a', 'b', 'c'], beats: [1, 2, 3].map((i) => ({ headline: `Step ${i} ${t}`, narration: `Plain sentence number ${i} about ${t} here. ${'This is another plain sentence with a handful of ordinary words in it. '.repeat(3)}` })) });
const put = (track, name, spec) => { const d = path.join(home, 'stock', track); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, name), typeof spec === 'string' ? spec : JSON.stringify(spec)); return d; };
const job = (date, over = {}) => { const j = new Job(c, date); j.set({ track: 'shorts', idea: null, ...over }); return j; };

test('stock: the first spec that passes check is used and marked .used; a broken one is left alone; other tracks are not touched', async () => {
  const d = put('shorts', '001-broken.json', '{not json');
  put('shorts', '002-ok.json', good('dns'));
  const o = put('instagram', '001-other.json', good('other'));
  const r = await writeSpec(c, job('2031-03-01'));
  assert.equal(r.brain, 'stock'); assert.match(r.spec.title, /dns/);
  assert.ok(fs.existsSync(path.join(d, '002-ok.json.used')) && fs.existsSync(path.join(d, '001-broken.json')));
  assert.ok(fs.existsSync(path.join(o, '001-other.json')));
});

test('stock: empty stock or a requested topic falls through (and the requested topic keeps the stock)', async () => {
  await assert.rejects(writeSpec(c, job('2031-03-02')), /every brain failed/);
  const d = put('long', '001.json', good('kept'));
  await assert.rejects(writeSpec(c, job('2031-03-03', { track: 'long', idea: 'my own topic' })), /every brain failed/);
  assert.ok(fs.existsSync(path.join(d, '001.json')));
});
