import { fake, cfg, keys, home, now } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { loadStyle } = await import('../src/style.js');
const { writeSpec, specPrompt } = await import('../src/brain.js');
const { Job } = await import('../src/lib.js');

const c = cfg({ style: 'styles/minimal', theme: 'themes/default.json' });
await loadStyle(c);
fs.mkdirSync(path.join(home, 'inbox'), { recursive: true });

test('a finished spec in inbox/<date>.json is used as-is', async () => {
  keys(false);
  fs.copyFileSync(new URL('../examples/spec-example.json', import.meta.url), path.join(home, 'inbox', '2030-02-01.json'));
  const r = await writeSpec(c, new Job(c, '2030-02-01'));
  assert.equal(r.brain, 'you (inbox)');
});

test('inbox/next.txt becomes the topic, once', async () => {
  keys(false);
  fs.writeFileSync(path.join(home, 'inbox', 'next.txt'), 'why HTTPS needs certificates');
  const j = new Job(c, '2030-02-02');
  await assert.rejects(writeSpec(c, j), /every brain failed/);   // no brains configured in the test
  assert.equal(j.s.idea, 'why HTTPS needs certificates');
  assert.match(specPrompt(c, j), /TODAY'S TOPIC.*why HTTPS needs certificates/);
  assert.equal(fs.existsSync(path.join(home, 'inbox', 'next.txt')), false);
});

test('"idea: …" sent to the bot becomes the topic', async () => {
  keys();
  fake.updates = [{ update_id: 1, message: { text: 'idea: how a CDN works', date: now(), chat: { id: 42 } } }];
  const j = new Job(c, '2030-02-03');
  await assert.rejects(writeSpec(c, j), /every brain failed/);
  assert.equal(j.s.idea, 'how a CDN works');
});

test('no idea anywhere → the brain picks the topic', async () => {
  keys(); fake.updates = [];
  const j = new Job(c, '2030-02-04');
  await assert.rejects(writeSpec(c, j), /every brain failed/);
  assert.equal(j.s.idea, null);
  assert.doesNotMatch(specPrompt(c, j), /TODAY'S TOPIC/);
});
