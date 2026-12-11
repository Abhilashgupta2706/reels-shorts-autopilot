import test from 'node:test';
import assert from 'node:assert/strict';
import { schedulePost } from '../src/uplika.js';

// A fake Uplika: the first POST with a key answers 422 idempotency_key_reused, a fresh key is accepted.
test('schedulePost retries once with a fresh key on idempotency_key_reused', async () => {
  const keys = [], real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const k = init.headers?.['Idempotency-Key'] || init.headers?.['idempotency-key']; keys.push(k);
    return keys.length === 1
      ? new Response(JSON.stringify({ error: 'idempotency_key_reused' }), { status: 422 })
      : new Response(JSON.stringify({ id: 'post_x' }), { status: 200 });
  };
  process.env.UPLIKA_TOKEN = 't';
  try {
    const cfg = { publish: { privacy: 'public', uplika: { token_env: 'UPLIKA_TOKEN' } }, _video: { width: 1080, height: 1920 } };
    const res = await schedulePost(cfg, { platform: 'youtube', accountId: 'a', mediaId: 'm', title: 't', description: 'd', tags: [], scheduledAt: '2026-12-12T10:00:00', key: 'k1' });
    assert.equal(res.id, 'post_x'); assert.equal(keys.length, 2); assert.equal(keys[0], 'k1'); assert.notEqual(keys[1], 'k1');
  } finally { globalThis.fetch = real; }
});
