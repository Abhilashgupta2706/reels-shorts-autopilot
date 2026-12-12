import { calls, fake, cfg, keys, home } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { youtubeAccount, uploadMedia, schedulePost, reschedule, deletePost } = await import('../src/uplika.js');

const video = path.join(home, 'v.mp4'); fs.writeFileSync(video, Buffer.alloc(2048));

test('no API key → clear error', async () => {
  keys(false);
  await assert.rejects(youtubeAccount(cfg()), /UPLIKA|API key/);
});

test('picks the only YouTube account, or the configured one', async () => {
  keys();
  assert.equal(await youtubeAccount(cfg()), 'conn_yt');
  fake.accounts = [{ id: 'conn_a', platform: 'youtube' }, { id: 'conn_b', platform: 'youtube' }];
  const c = cfg(); c.publish.uplika.account_id = 'conn_b';
  assert.equal(await youtubeAccount(c), 'conn_b');
  c.publish.uplika.account_id = '';
  await assert.rejects(youtubeAccount(c), /no YouTube account/);
  fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }];
});

test('upload = presign → PUT (no auth header) → complete', async () => {
  keys(); calls.length = 0;
  const m = await uploadMedia(cfg(), video, { durationMs: 60000 });
  assert.equal(m.id, 'med_1');
  const seq = calls.map(c => `${c.method} ${new URL(c.url).pathname}`);
  assert.deepEqual(seq, ['POST /v1/media/presign', 'PUT /put', 'POST /v1/media/med_1/complete']);
  assert.equal(calls[0].body.bytes, 2048);
  assert.equal(calls[1].headers.authorization, undefined);
});

test('schedule holds the post in Uplika (scheduledAt), public at that time, with an Idempotency-Key', async () => {
  keys(); calls.length = 0;
  await schedulePost(cfg(), { accountId: 'conn_yt', mediaId: 'med_1', title: 'T'.repeat(150), description: 'd', tags: ['a'], scheduledAt: '2030-01-01T18:00:00+05:30', key: 'k1' });
  const c = calls.at(-1);
  assert.equal(c.headers['Idempotency-Key'], 'k1');
  assert.equal(c.body.scheduledAt, '2030-01-01T18:00:00+05:30');
  assert.equal(c.body.options.youtube.privacyStatus, 'public');
  assert.equal(c.body.options.youtube.publishAt, undefined);
  assert.equal(c.body.options.youtube.title.length, 100);
});

test('reschedule = PATCH scheduledAt; delete = DELETE', async () => {
  keys(); calls.length = 0;
  await reschedule(cfg(), 'post_1', '2030-01-03T18:00:00+05:30');
  await deletePost(cfg(), 'post_1');
  assert.equal(calls[0].method, 'PATCH'); assert.match(calls[0].url, /\/v1\/posts\/post_1$/); assert.equal(calls[0].body.scheduledAt, '2030-01-03T18:00:00+05:30');
  assert.equal(calls[1].method, 'DELETE'); assert.match(calls[1].url, /\/v1\/posts\/post_1$/);
});

test('a failed target or an HTTP error is an error, not a success', async () => {
  keys(); fake.postStatus = 'failed';
  await assert.rejects(schedulePost(cfg(), { accountId: 'a', mediaId: 'm', title: 't', description: 'd', tags: [], scheduledAt: 'x', key: 'k' }), /quota/);
  fake.postStatus = 'scheduled'; fake.status = { '/posts': 403 };
  await assert.rejects(schedulePost(cfg(), { accountId: 'a', mediaId: 'm', title: 't', description: 'd', tags: [], scheduledAt: 'x', key: 'k' }), /403/);
  fake.status = {};
});

test('upload retries a transient presign 524 and then succeeds', async () => {
  keys(); calls.length = 0; process.env.AGP_RETRY_MS = '1';
  let n = 0; const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).endsWith('/media/presign') && n++ < 2) ? { ok: false, status: 524, text: async () => 'timeout' } : real(url, opts);
  try { const m = await uploadMedia(cfg(), video); assert.equal(m.id, 'med_1'); assert.equal(n, 3); }
  finally { globalThis.fetch = real; delete process.env.AGP_RETRY_MS; }
});
