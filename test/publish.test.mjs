import { cfg, keys, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { tell } = await import('../src/notify.js');
const { publish } = await import('../src/publish.js');
const { Job } = await import('../src/lib.js');

const makeJob = () => {
  const j = new Job(cfg(), '2030-01-02');
  fs.writeFileSync(j.f('final.mp4'), Buffer.alloc(100));
  j.set({ slot: new Date(Date.now() + 864e5).toISOString(), slotIso: 'x', spec: { title: 'T', tags: ['a'], description: 'd' }, analysis: {}, qc: { duration: 60 } });
  return j;
};

test('tell() reports false when Telegram is not set up', async () => {
  keys(false);
  assert.equal(await tell(cfg(), 'hi'), false);
});

test('nothing configured → publish fails loudly (never a silent "done")', async () => {
  keys(false);
  await assert.rejects(publish(cfg(), makeJob()), /no publish method worked/);
});

test('Uplika configured → scheduled once; a retry does not post again', async () => {
  keys();
  const j = makeJob();
  const r1 = await publish(cfg(), j);
  assert.equal(r1.via, 'uplika'); assert.equal(r1.postId, 'post_1');
  const r2 = await publish(cfg(), j);
  assert.match(r2.note, /already scheduled/);
});
