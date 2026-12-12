import { calls, fake, cfg, keys, home, now } from './fake.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const { accountFor, schedulePost } = await import('../src/uplika.js');
const { publish, platforms } = await import('../src/publish.js');
const { instagramCaption, instagramHashtags } = await import('../src/spec.js');
const { manage, detailsText, codeOf } = await import('../src/manage.js');
const { ledger } = await import('../src/lib.js');

const both = () => { const c = cfg(); c.publish.platforms = ['youtube', 'instagram']; c.publish.instagram = {}; return c; };
const spec = { title: 'Why Postgres allows 100 connections', description: 'Each connection is a process.', full_list: '5) Pooling …',
  tags: ['AGorithm', 'connection pooling'], hashtags: ['#shorts', '#postgres'] };
function fakeJob() {
  const dir = path.join(home, 'work-ig'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'final.mp4'), Buffer.alloc(2048)); fs.writeFileSync(path.join(dir, 'cover.png'), Buffer.alloc(512));
  const s = { spec, slot: '2030-01-01T12:30:00.000Z', slotIso: '2030-01-01T18:00:00+05:30', qc: { duration: 62 }, log: [] };
  return { date: '2030-01-01', s, f: n => path.join(dir, n), set(o) { Object.assign(s, o); }, note(m) { s.log.push(m); } };
}

test('platforms: default YouTube only; unknown names are refused', () => {
  assert.deepEqual(platforms(cfg()), ['youtube']);
  assert.deepEqual(platforms(both()), ['youtube', 'instagram']);
  const c = cfg(); c.publish.platforms = ['tiktok']; assert.throws(() => platforms(c), /unknown platform/);
});

test('accounts are found per platform (the only one, or the configured id)', async () => {
  keys(); fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }, { id: 'conn_ig', platform: 'instagram' }];
  assert.equal(await accountFor(cfg(), 'instagram'), 'conn_ig');
  assert.equal(await accountFor(cfg(), 'youtube'), 'conn_yt');
  fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }];
  await assert.rejects(accountFor(cfg(), 'instagram'), /no Instagram account/);
});

test('an Instagram post is a Reel with its own caption, cover and hashtags in the first comment', async () => {
  keys(); calls.length = 0;
  await schedulePost(both(), { platform: 'instagram', accountId: 'conn_ig', mediaId: 'med_1', title: 'T', description: 'yt text', tags: [],
    scheduledAt: '2030-01-01T18:00:00+05:30', key: 'k', instagram: { caption: 'IG caption', firstComment: '#a #b', coverMediaId: 'med_c' } });
  const b = calls.at(-1).body;
  assert.equal(b.content, 'IG caption');
  assert.deepEqual(b.options.instagram, { contentType: 'reel', shareToFeed: true, coverMediaId: 'med_c', firstComment: '#a #b' });
  assert.equal(b.options.youtube, undefined);
});

test('caption and hashtags are built from the spec when the style gives none', () => {
  assert.match(instagramCaption(spec), /^Why Postgres.*\n\nEach connection/s);
  assert.equal(instagramHashtags(spec), '#postgres #AGorithm #connectionpooling #reels');
  assert.equal(instagramCaption({ ...spec, instagram: { caption: 'Mine' } }), 'Mine');
  assert.ok(instagramCaption({ ...spec, full_list: 'x'.repeat(5000) }).length <= 2200);
});

test('publishing to both: one upload, a cover, two posts; one failing platform does not stop the other', async () => {
  keys(); calls.length = 0; fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }, { id: 'conn_ig', platform: 'instagram' }];
  const job = fakeJob();
  const res = await publish(both(), job);
  const posts = calls.filter(c => c.url.endsWith('/v1/posts'));
  assert.equal(posts.length, 2);
  assert.deepEqual(posts.map(p => p.body.accountIds[0]), ['conn_yt', 'conn_ig']);
  assert.equal(calls.filter(c => c.url.endsWith('/media/presign')).length, 2);   // video + cover
  assert.equal(posts[1].body.options.instagram.coverMediaId, 'med_1');
  assert.deepEqual(Object.keys(res.posts), ['youtube', 'instagram']);
  // instagram missing → youtube still scheduled, failure reported
  calls.length = 0; fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }];
  const r2 = await publish(both(), fakeJob());
  assert.deepEqual(Object.keys(r2.posts), ['youtube']); assert.match(r2.failed.instagram, /no Instagram account/);
  fake.accounts = [{ id: 'conn_yt', platform: 'youtube' }];
});

test('🗑 and ⏩ act on every platform of the video', async () => {
  keys(); fs.mkdirSync(path.join(home, 'state'), { recursive: true }); fs.rmSync(path.join(home, 'state', 'telegram-seen.json'), { force: true });
  const slot = new Date(Math.floor((Date.now() + 5 * 36e5) / 6e4) * 6e4).toISOString();
  const ROW = { date: '2030-02-01', slot, title: 'V', via: 'uplika', postId: 'p_yt', posts: { youtube: 'p_yt', instagram: 'p_ig' } };
  fs.writeFileSync(ledger.file, JSON.stringify([ROW]));
  calls.length = 0; fake.updates = [{ update_id: 900, callback_query: { id: 'q', data: `dly1:${codeOf(ROW)}`, message: { chat: { id: 42 }, date: now() } } }];
  await manage(cfg());
  assert.deepEqual(calls.filter(c => c.method === 'PATCH').map(c => c.url.split('/').pop()), ['p_yt', 'p_ig']);
  calls.length = 0; fake.updates = [{ update_id: 901, callback_query: { id: 'q2', data: `del:${codeOf(ROW)}`, message: { chat: { id: 42 }, date: now() } } }];
  await manage(cfg());
  assert.deepEqual(calls.filter(c => c.method === 'DELETE').map(c => c.url.split('/').pop()), ['p_yt', 'p_ig']);
  assert.match(calls.filter(c => c.url.endsWith('/sendMessage')).map(c => c.body.text).join(), /YouTube \+ Instagram/);
});

test('the details message has one part per platform', () => {
  const row = { slot: '2030-01-01T12:30:00.000Z', title: 'T', posts: { youtube: 'a', instagram: 'b' } };
  const d = detailsText(cfg(), row, { title: 'T', description: 'D', tags: ['x'], platforms: ['youtube', 'instagram'], instagram: { caption: 'C', firstComment: '#h' } });
  assert.equal(d.length, 2); assert.match(d[0], /YouTube/); assert.match(d[1], /CAPTION\nC[\s\S]*FIRST COMMENT\n#h/);
});
