import { calls, cfg, keys, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { tell } = await import('../src/notify.js');

test('a long message with a file is sent once (file, then the full text), not twice', async () => {
  keys(); calls.length = 0;
  const f = path.join(home, 'contact.jpg'); fs.writeFileSync(f, Buffer.alloc(100));
  assert.equal(await tell(cfg(), 'x'.repeat(1500), { file: f }), true);
  const texts = calls.filter(c => c.url.endsWith('/sendMessage'));
  assert.equal(calls.filter(c => c.url.endsWith('/sendDocument')).length, 1);
  assert.equal(texts.length, 1);
});
